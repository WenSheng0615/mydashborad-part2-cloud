import uuid
from database import get_db
from models.legacy import CalendarLabel, EventLabel
from routers.notes import owner, label_data
from sqlalchemy.dialects.sqlite import insert
from datetime import datetime, date, timedelta
from fastapi import APIRouter, Form, Request, HTTPException, Query
from fastapi.responses import JSONResponse

from services.google_auth_service import build_google_service, auth_error_body

from zoneinfo import ZoneInfo
from config import APP_TIMEZONE

router = APIRouter(prefix="/api/calendar", tags=["calendar"])


def _calendar_service(request: Request):
    service, result = build_google_service(request, 'calendar', 'v3')
    if not service:
        body, status = auth_error_body(result)
        return None, JSONResponse(body, status)
    return service, None

def calendar_range(year, month, full_weeks):
    zone = ZoneInfo(APP_TIMEZONE)
    start = datetime(year, month, 1, tzinfo=zone)
    end = datetime(year + (month == 12), month % 12 + 1, 1, tzinfo=zone)
    if full_weeks:
        start -= timedelta(days=(start.weekday() + 1) % 7)
        end += timedelta(days=(6 - end.weekday()) % 7)
    return start, end


@router.get("/events")
def get_events(request: Request, year: int, month: int, full_weeks: bool = False):
    service, err = _calendar_service(request)
    if err: return err
    try:
        start_date, end_date = calendar_range(year, month, full_weeks)

        events_result = service.events().list(
            calendarId='primary',
            timeMin=start_date.isoformat(),
            timeMax=end_date.isoformat(),
            singleEvents=True,
            orderBy='startTime'
        ).execute()

        formatted = []
        for e in events_result.get('items', []):
            is_all_day = 'date' in e['start']
            start = e['start'].get('dateTime', e['start'].get('date'))
            end = e['end'].get('dateTime', e['end'].get('date'))
            formatted.append({
                'id': e['id'], 'label_key': 'google:' + e['id'],
                'location': e.get('location',''), 'summary': e.get('summary', '(無標題)'),
                'description': e.get('description', ''),
                'start': start,
                'end': end,
                'is_all_day': is_all_day
            })
        return JSONResponse({"events": formatted})
    except Exception as e: return JSONResponse({"error": "外部服務暫時無法完成操作，請稍後重試"}, 500)

def event_body(summary, description, start_date, start_time, end_date, end_time, is_all_day):
    summary = summary.strip()
    if not summary or len(summary) > 500 or len(description) > 10000:
        raise HTTPException(422, "標題需為 1–500 字；描述最多 10000 字")
    try:
        if is_all_day:
            start, end = date.fromisoformat(start_date), date.fromisoformat(end_date)
            body = {"start": {"date": start.isoformat()}, "end": {"date": end.isoformat()}}
        else:
            zone = ZoneInfo(APP_TIMEZONE)
            start = datetime.fromisoformat(f"{start_date}T{start_time}").replace(tzinfo=zone)
            end = datetime.fromisoformat(f"{end_date}T{end_time}").replace(tzinfo=zone)
            body = {"start": {"dateTime": start.isoformat(), "timeZone": APP_TIMEZONE},
                    "end": {"dateTime": end.isoformat(), "timeZone": APP_TIMEZONE}}
        if end <= start:
            raise ValueError()
    except ValueError:
        raise HTTPException(422, "請檢查日期時間；結束必須晚於開始，全天結束日不包含在行程內")
    return {"summary": summary, "description": description, **body}


@router.post("/add")
@router.post("/icloud/update")
@router.post("/update")
def save_event(request: Request, summary: str = Form(...), description: str = Form(""),
               start_date: str = Form(...), start_time: str = Form(""),
               end_date: str = Form(...), end_time: str = Form(""),
               is_all_day: bool = Form(False), event_id: str = Form(""),
               location: str = Form("",max_length=1000), include_location: bool = Form(False),
               event_key: str = Form(""), version: str = Form("")):
    updating = request.url.path.endswith("/update")
    if updating and not event_id.strip():
        raise HTTPException(422, "缺少行程 ID")
    body = event_body(summary, description, start_date, start_time, end_date, end_time, is_all_day)
    if location or include_location:
        body["location"] = location.strip()
    if request.url.path.endswith("/icloud/update"):
        from services.icloud_calendar import update_event
        user = calendar_owner(request)
        try:
            return update_event(user,event_id,event_key,version,body)
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(502,"iCloud 無法確認儲存結果，請重新載入確認行程與編輯權限")
    service, err = _calendar_service(request)
    if err: return err
    try:
        if updating:
            # Patch only editable fields, retaining attendees/reminders and provider metadata.
            service.events().patch(calendarId="primary", eventId=event_id, body=body).execute()
        else:
            service.events().insert(calendarId="primary", body=body).execute()
        return {"status": "success"}
    except Exception:
        return JSONResponse({"error": "Google 行程儲存失敗，請稍後再試"}, 502)

@router.post("/delete")
def delete_event(request: Request, event_id: str = Form(...)):
    service, err = _calendar_service(request)
    if err: return err
    try:
        service.events().delete(calendarId='primary', eventId=event_id).execute()
        return {"status": "success"}
    except Exception as e: return JSONResponse({"error": "外部服務暫時無法完成操作，請稍後重試"}, 500)


@router.get("/icloud/events")
def icloud_events(request: Request, year: int = Query(ge=1970, le=9998), month: int = Query(ge=1, le=12), full_weeks: bool = False):
    from database import get_session_info
    from services.icloud_calendar import read_events
    session = get_session_info(request.cookies.get("session_id"))
    if not session or not session.user_email:
        raise HTTPException(401, "請先登入")
    start, end = calendar_range(year, month, full_weeks)
    try:
        return read_events(session.user_email, start, end)
    except Exception:
        return JSONResponse({"error": "iCloud 暫時無法讀取，請檢查連線設定或稍後重試"}, 502)


def calendar_owner(request):
    user = owner(request)
    if user.endswith("@focusflow.local"):
        raise HTTPException(403, "請先登入正式帳號")
    return user


@router.get("/labels")
def get_labels(request: Request):
    user = calendar_owner(request)
    with get_db() as db:
        labels = db.query(CalendarLabel).filter_by(user_email=user).order_by(CalendarLabel.name)
        assignments = db.query(EventLabel).filter_by(user_email=user)
        return {"labels": [label_data(row) for row in labels],
                "assignments": {row.event_key: row.label_id for row in assignments}}


def owned_calendar_label(db, user, label_id):
    row = db.query(CalendarLabel).filter_by(id=label_id, user_email=user).first()
    if row is None:
        raise HTTPException(404, "找不到日曆標籤")
    return row


def assign(db, user, event_key, label_id):
    if not label_id:
        db.query(EventLabel).filter_by(user_email=user, event_key=event_key).delete()
        return
    query = insert(EventLabel).values(user_email=user, event_key=event_key, label_id=label_id)
    db.execute(query.on_conflict_do_update(index_elements=["user_email","event_key"], set_={"label_id": label_id}))


@router.post("/labels")
def save_label(request: Request, name: str = Form(...,max_length=40),
               hex_color: str = Form(...,pattern="^#[a-fA-F0-9]{6}$"),
               label_id: str = Form(""), event_key: str = Form("",max_length=2048)):
    user = calendar_owner(request)
    if not name.strip():
        raise HTTPException(422,"請輸入標籤名稱")
    with get_db() as db:
        row = owned_calendar_label(db,user,label_id) if label_id else CalendarLabel(id=str(uuid.uuid4()),user_email=user)
        row.name, row.hex_color = name.strip(), hex_color.upper()
        db.add(row)
        db.flush()
        if event_key:
            assign(db,user,event_key,row.id)
        db.commit()
        return label_data(row)


@router.post("/assignment")
def set_assignment(request: Request, event_key: str = Form(...,max_length=2048), label_id: str = Form("")):
    user = calendar_owner(request)
    with get_db() as db:
        if label_id:
            owned_calendar_label(db,user,label_id)
        assign(db,user,event_key,label_id)
        db.commit()
        return {"status":"success"}
