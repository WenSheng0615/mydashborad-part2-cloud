from datetime import datetime
from types import SimpleNamespace
from unittest.mock import MagicMock
from zoneinfo import ZoneInfo

from services import icloud_calendar


def test_icloud_requires_session(client):
    assert client.get('/api/calendar/icloud/events?year=2026&month=10').status_code == 401


def test_icloud_owner_isolation(alice, monkeypatch):
    monkeypatch.setenv('ICLOUD_OWNER_EMAIL', 'someone-else@example.test')
    assert alice.get('/api/calendar/icloud/events?year=2026&month=10').json() == {'events': [], 'status': 'not_configured'}
    assert alice.get('/api/calendar/icloud/events?year=2026&month=13').status_code == 422


def test_icloud_errors_redacted(alice, monkeypatch):
    def fail(*args):
        raise RuntimeError('secret-password')
    monkeypatch.setattr(icloud_calendar, 'read_events', fail)
    response = alice.get('/api/calendar/icloud/events?year=2026&month=10')
    assert response.status_code == 502
    assert 'secret-password' not in response.text


def test_icloud_readonly_all_day_and_timezone(monkeypatch, db):
    import sys
    from icalendar import Calendar
    source = Calendar.from_ical('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:all-day\r\nDTSTART;VALUE=DATE:20261011\r\nSUMMARY:Holiday\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:timed\r\nDTSTART:20261011T160000Z\r\nDTEND:20261011T170000Z\r\nSUMMARY:Meeting\r\nEND:VEVENT\r\nEND:VCALENDAR')
    dav = MagicMock()
    calendar = dav.return_value.__enter__.return_value.principal.return_value.calendars.return_value = [MagicMock()]
    calendar[0].search.return_value = [SimpleNamespace(icalendar_instance=source)]
    monkeypatch.setitem(sys.modules, 'caldav', SimpleNamespace(DAVClient=dav))
    for key, value in {'ICLOUD_OWNER_EMAIL':'alice@example.test','ICLOUD_USERNAME':'test','ICLOUD_APP_PASSWORD':'test'}.items():
        monkeypatch.setenv(key, value)
    result = icloud_calendar.read_events('alice@example.test', datetime(2026,10,1,tzinfo=ZoneInfo('UTC')), datetime(2026,11,1,tzinfo=ZoneInfo('UTC')))
    assert result['status'] == 'connected'
    assert result['events'][0]['end'] == '2026-10-12'
    assert all(e['read_only'] and e['source'] == 'icloud' for e in result['events'])
    dav.return_value.__exit__.assert_called_once()


def test_conditional_icloud_edit(alice,monkeypatch):
    import caldav
    from services import connection_service
    from icalendar import Calendar
    raw = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:demo\r\nDTSTART;VALUE=DATE:20261216\r\nSUMMARY:Party\r\nX-TEST:keep\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n'
    dav = MagicMock()
    client = dav.return_value.__enter__.return_value
    book = MagicMock(url='calendar')
    client.principal.return_value.calendars.return_value=[book]
    book.search.return_value=[SimpleNamespace(icalendar_instance=Calendar.from_ical(raw),url='item')]
    book.event_by_uid.return_value.url='item'
    monkeypatch.setattr(caldav,'DAVClient',dav)
    monkeypatch.setattr(connection_service,'icloud_config',lambda user: dict(username='demo',password='demo'))
    event=alice.get('/api/calendar/icloud/events?year=2026&month=12').json()['events'][0]
    assert not event['read_only']
    data=dict(event_id='demo',event_key=event['label_key'],version=event['version'],summary='交換禮物',location='圖書館',start_date='2026-12-16',end_date='2026-12-17',is_all_day=True)
    response=SimpleNamespace(status=200,raw=raw,headers={'ETag':'"one"'})
    client.request.side_effect=[response,SimpleNamespace(status=204)]
    path='/api/calendar/icloud/update'
    assert alice.post(path,data=data).status_code==200
    args=client.request.call_args.kwargs
    assert args['headers']['If-Match']=='"one"'
    updated=Calendar.from_ical(args['body']).walk('VEVENT')[0]
    assert str(updated['LOCATION'])=='圖書館' and str(updated['X-TEST'])=='keep'
    client.request.side_effect=[response,SimpleNamespace(status=412)]
    assert alice.post(path,data=data).status_code==409
    client.request.side_effect=[response]
    assert alice.post(path,data=dict(data,version='old')).status_code==409
    assert alice.post(path,data=dict(data,event_key='other')).status_code==404
