import asyncio
import json
import logging
from typing import Dict, Set, Optional
from fastapi import WebSocket
from app.config import settings

logger = logging.getLogger("websocket.manager")


class ConnectionManager:
    def __init__(self):
        # user_id -> Set of active WebSockets
        self.active_connections: Dict[str, Set[WebSocket]] = {}
        self.pubsub_task: Optional[asyncio.Task] = None
        self._lock = asyncio.Lock()

    async def connect(self, user_id: str, websocket: WebSocket):
        await websocket.accept()
        async with self._lock:
            if user_id not in self.active_connections:
                self.active_connections[user_id] = set()
            self.active_connections[user_id].add(websocket)
        logger.info(f"WebSocket connected for user {user_id}. Total sockets: {len(self.active_connections[user_id])}")

    async def disconnect(self, user_id: str, websocket: WebSocket):
        async with self._lock:
            if user_id in self.active_connections:
                self.active_connections[user_id].discard(websocket)
                if not self.active_connections[user_id]:
                    del self.active_connections[user_id]
        logger.info(f"WebSocket disconnected for user {user_id}")

    async def send_personal_message(self, user_id: str, message: dict):
        """Send message directly to all active connections of a user."""
        sockets_to_remove = set()
        async with self._lock:
            sockets = list(self.active_connections.get(user_id, set()))

        for ws in sockets:
            try:
                await ws.send_text(json.dumps(message))
            except Exception as e:
                logger.warning(f"Error sending WS message to user {user_id}: {e}")
                sockets_to_remove.add(ws)

        if sockets_to_remove:
            async with self._lock:
                if user_id in self.active_connections:
                    for s in sockets_to_remove:
                        self.active_connections[user_id].discard(s)

    async def broadcast_all(self, message: dict):
        for user_id in list(self.active_connections.keys()):
            await self.send_personal_message(user_id, message)

    async def start_redis_listener(self):
        """Redis Pub/Sub background listener for multi-worker scaling."""
        from app.redis_client import redis_service
        
        while True:
            try:
                if redis_service.client:
                    pubsub = redis_service.client.pubsub()
                    await pubsub.psubscribe("user:*")
                    logger.info("Redis Pub/Sub listener started for channel pattern 'user:*'")
                    
                    async for raw_msg in pubsub.listen():
                        if raw_msg["type"] == "pmessage":
                            channel = raw_msg["channel"]  # e.g., "user:123"
                            user_id = channel.split("user:")[-1]
                            data_str = raw_msg["data"]
                            try:
                                data = json.loads(data_str)
                                await self.send_personal_message(user_id, data)
                            except Exception as parse_err:
                                logger.error(f"Error parsing redis pubsub message: {parse_err}")
                else:
                    await asyncio.sleep(2.0)
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Redis Pub/Sub listener error: {e}. Retrying in 5 seconds...")
                await asyncio.sleep(5.0)


ws_manager = ConnectionManager()
