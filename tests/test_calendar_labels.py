import database


def test_shared_calendar_label(alice):
    path = '/api/calendar/'
    fields = {'name':'課業','hex_color':'#f3f3f3'}
    label = alice.post(path+'labels',data=dict(fields,event_key='icloud:1')).json()
    assignment = {'label_id':label['id'],'event_key':'google:1'}
    assert alice.post(path+'assignment',data=assignment).status_code == 200
    updated = dict(fields,name='專題',hex_color='#abcdef',label_id=label['id'])
    assert alice.post(path+'labels',data=updated).status_code == 200
    state = alice.get(path+'labels').json()
    assert state['labels'] == [dict(id=label['id'],name='專題',hex_color='#ABCDEF')]
    assert state['assignments'] == dict.fromkeys(['google:1','icloud:1'],label['id'])
    assert alice.get('/api/notes/').json()['labels']==[]
    assert alice.post(path+'assignment',data={'event_key':'google:1'}).status_code==200
    assert list(alice.get(path+'labels').json()['assignments'])==['icloud:1']
    database.save_session('bob','{}','bob@example.test',3600)
    alice.cookies.set('session_id','bob')
    assert alice.get(path+'labels').json()=={'labels':[],'assignments':{}}
    assert alice.post(path+'labels',data=updated).status_code==404
    assert alice.post(path+'assignment',data=assignment).status_code==404
