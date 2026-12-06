import hashlib
import json
from fastapi import HTTPException
import os
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from config import APP_TIMEZONE


def times(component):
    begins = component.decoded("DTSTART")
    all_day = isinstance(begins, date) and not isinstance(begins, datetime)
    finishes = component.decoded("DTEND") if "DTEND" in component else begins + (
        component.decoded("DURATION") if "DURATION" in component else
        timedelta(days=1) if all_day else timedelta(0))
    if not all_day:
        zone = ZoneInfo(APP_TIMEZONE)
        begins = begins.replace(tzinfo=zone) if begins.tzinfo is None else begins.astimezone(zone)
        finishes = finishes.replace(tzinfo=zone) if finishes.tzinfo is None else finishes.astimezone(zone)
    return begins, finishes, all_day

def read_events(owner, start, end):
    from services.connection_service import icloud_config
    settings=icloud_config(owner)
    if not settings:return {"events":[],"status":"not_configured"}
    username,password=settings['username'],settings['password']
    import caldav
    events = []
    # Fixed trusted service URL; users cannot supply arbitrary network targets.
    with caldav.DAVClient(url="https://caldav.icloud.com/", username=username,
                          password=password, timeout=15) as client:
        for calendar in client.principal().calendars():
            for resource in calendar.search(start=start, end=end, event=True, expand=True):
                for component in resource.icalendar_instance.walk("VEVENT"):
                    if str(component.get("STATUS", "")) == "CANCELLED":
                        continue
                    begins, finishes, all_day = times(component)
                    uid = str(component.get("UID", ""))
                    recurrence = component.get("RECURRENCE-ID")
                    instance = recurrence.to_ical().decode() if recurrence else ""
                    identity = json.dumps([username, str(getattr(calendar, "url", "")), uid, instance])
                    label_key = "icloud:" + hashlib.sha256(identity.encode()).hexdigest() if uid else ""
                    events.append({"id": str(component.get("UID", "")),
                                   "label_key": label_key, "summary": str(component.get("SUMMARY", "(無標題)")),
                                   "description": str(component.get("DESCRIPTION", "")),
                                   "start": begins.isoformat(), "end": finishes.isoformat(),
                                   "is_all_day": all_day, "source": "icloud", "read_only": not uid or restricted(component) or not getattr(resource,"url",None),
                                   "version": version(component), "location": str(component.get("LOCATION",""))})
    return {"events": events, "status": "connected"}


def restricted(component):
    return any(k in component for k in ("RRULE","RECURRENCE-ID","RDATE","EXDATE","ATTENDEE","ORGANIZER"))


def version(component):
    start, end, _ = times(component)
    fields = [str(component.get(k,"")) for k in ("SUMMARY","DESCRIPTION","LOCATION","STATUS")]
    return hashlib.sha256(json.dumps(fields+[start.isoformat(),end.isoformat()]).encode()).hexdigest()


def patch_calendar(raw, uid, expected, body):
    from icalendar import Calendar
    calendar = Calendar.from_ical(raw)
    events = calendar.walk("VEVENT")
    if len(events)!=1 or str(events[0].get('UID'))!=uid or restricted(events[0]):
        raise HTTPException(403,"重複或邀請行程請在 Apple 行事曆編輯")
    event = events[0]
    if version(event)!=expected:
        raise HTTPException(409,"行程已更新，請重新載入後再編輯")
    for field in ('summary','description','location'):
        if field in body and str(event.get(field,'')) != body[field]:
            event.pop(field,None)
            if body[field]:
                event.add(field,body[field])
    start,end,_ = times(event)
    def date_value(spec):
        if 'date' in spec:
            return date.fromisoformat(spec['date'])
        return datetime.fromisoformat(spec['dateTime']).astimezone(ZoneInfo('UTC'))
    values = [date_value(body[key]) for key in ('start','end')]
    minute = lambda t: t.replace(second=0,microsecond=0) if isinstance(t,datetime) else t
    if values != [minute(start),minute(end)]:
        event.pop('DURATION',None)
        for key,value in zip(('DTSTART','DTEND'),values):
            event.pop(key,None)
            event.add(key,value)
    for key in ('LAST-MODIFIED','DTSTAMP'):
        event.pop(key,None)
        event.add(key,datetime.now(ZoneInfo('UTC')))
    return calendar.to_ical().decode()


def update_event(owner, uid, key, expected, body):
    from services.connection_service import icloud_config
    import caldav
    settings = icloud_config(owner)
    if not settings:
        raise HTTPException(403,"請先連接 iCloud")
    with caldav.DAVClient(url="https://caldav.icloud.com/",username=settings["username"],
                          password=settings["password"],timeout=15) as client:
        for calendar in client.principal().calendars():
            identity = json.dumps([settings['username'],str(calendar.url),uid,''])
            if 'icloud:'+hashlib.sha256(identity.encode()).hexdigest()!=key:
                continue
            url=str(calendar.event_by_uid(uid).url)
            response=client.request(url)
            etag=response.headers.get('ETag')
            if response.status!=200 or not etag or etag.startswith('W/'):
                raise HTTPException(409,"無法確認行程版本，請重新載入")
            content=patch_calendar(response.raw,uid,expected,body)
            response=client.request(url,method='PUT',body=content,headers={'Content-Type':'text/calendar; charset=utf-8','If-Match':etag})
            if response.status==412:
                raise HTTPException(409,"行程已更新，請重新載入後再編輯")
            if response.status==403:
                raise HTTPException(403,"這個行事曆沒有編輯權限")
            if response.status not in (200,201,204):
                raise HTTPException(502,"iCloud 儲存失敗")
            return {"status":"success"}
    raise HTTPException(404,"找不到可編輯的行程")
