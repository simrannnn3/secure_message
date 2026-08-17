import os
import aiofiles
from typing import Tuple
from app.config import settings
from app.auth.security import encrypt_bytes, decrypt_bytes


class AttachmentStorage:
    def __init__(self):
        self.upload_dir = settings.UPLOAD_DIR
        os.makedirs(self.upload_dir, exist_ok=True)

    async def save_encrypted_file(self, file_id: str, raw_data: bytes) -> str:
        encrypted_data = encrypt_bytes(raw_data)
        file_path = os.path.join(self.upload_dir, f"{file_id}.enc")
        async with aiofiles.open(file_path, "wb") as f:
            await f.write(encrypted_data)
        return file_path

    async def read_decrypted_file(self, file_path: str) -> bytes:
        if not os.path.exists(file_path):
            raise FileNotFoundError("Encrypted file not found on disk")
        async with aiofiles.open(file_path, "rb") as f:
            encrypted_data = await f.read()
        return decrypt_bytes(encrypted_data)

    async def delete_file(self, file_path: str):
        if os.path.exists(file_path):
            os.remove(file_path)


storage_manager = AttachmentStorage()
