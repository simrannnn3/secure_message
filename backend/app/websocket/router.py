import logging
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query, status
from app.auth.security import decode_jwt_token
from app.websocket.manager import ws_manager

logger = logging.getLogger("websocket.router")

router = APIRouter(tags=["WebSockets"])


@router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    token: str = Query(..., description="JWT Access token for authentication"),
):
    payload = decode_jwt_token(token)
    if not payload or payload.get("type") != "access":
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    user_id = payload.get("sub")
    if not user_id:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await ws_manager.connect(user_id, websocket)
    
    # Send welcome / connected status
    try:
        await websocket.send_json({
            "type": "connection:established",
            "payload": {"user_id": user_id, "message": "Connected to Secure Message Box real-time network."},
        })
        
        while True:
            # Keep connection alive, listen for ping/client messages
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        await ws_manager.disconnect(user_id, websocket)
    except Exception as e:
        logger.warning(f"WebSocket exception for user {user_id}: {e}")
        await ws_manager.disconnect(user_id, websocket)
