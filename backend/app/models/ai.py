import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Float, Boolean, DateTime, ForeignKey, Index, Text
from sqlalchemy.orm import relationship
from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class AIAnalysis(Base):
    __tablename__ = "ai_analyses"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    message_id = Column(String(36), ForeignKey("messages.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    sensitivity_level = Column(String(20), nullable=False)
    confidence = Column(Float, nullable=False)
    detected_categories_json = Column(Text, nullable=True)  # JSON array of category names
    recommendation_json = Column(Text, nullable=True)  # JSON dict of recommended settings
    applied_preset = Column(String(50), nullable=True)
    user_overrode = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    # Relationships
    message = relationship("Message", back_populates="ai_analysis")
