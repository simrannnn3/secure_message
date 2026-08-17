from typing import List
from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_

from app.database import get_db
from app.models.user import User
from app.schemas.user import UserResponse, UserProfileUpdate, UserSearchItem
from app.auth.dependencies import get_current_user

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/profile", response_model=UserResponse, summary="Get user profile")
async def get_profile(current_user: User = Depends(get_current_user)):
    return current_user


@router.put("/profile", response_model=UserResponse, summary="Update user profile")
async def update_profile(
    req: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if req.full_name is not None:
        current_user.full_name = req.full_name
    await db.commit()
    await db.refresh(current_user)
    return current_user


@router.get("/search", response_model=List[UserSearchItem], summary="Search users for message recipients")
async def search_users(
    q: str = Query(..., min_length=1, max_length=50),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    search_term = f"%{q.strip().lower()}%"
    result = await db.execute(
        select(User)
        .where(
            User.is_active == True,
            User.id != current_user.id,
            or_(
                User.username.ilike(search_term),
                User.email.ilike(search_term),
                User.full_name.ilike(search_term),
            ),
        )
        .limit(10)
    )
    users = result.scalars().all()
    return users
