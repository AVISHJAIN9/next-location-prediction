try:
    from backend.app.db.base_class import Base
    from backend.app.models.user import User
    from backend.app.models.place import Place
    from backend.app.models.checkin import CheckIn
    from backend.app.models.session import Session
    from backend.app.models.prediction import PredictionLog
    from backend.app.models.feedback import Feedback
    from backend.app.models.feature_store import FeatureStore
    from backend.app.models.metrics import ModelMetric
    from backend.app.models.privacy import PrivacyConsent
except ImportError:
    from app.db.base_class import Base
    from app.models.user import User
    from app.models.place import Place
    from app.models.checkin import CheckIn
    from app.models.session import Session
    from app.models.prediction import PredictionLog
    from app.models.feedback import Feedback
    from app.models.feature_store import FeatureStore
    from app.models.metrics import ModelMetric
    from app.models.privacy import PrivacyConsent

__all__ = [
    "Base",
    "User",
    "Place",
    "CheckIn",
    "Session",
    "PredictionLog",
    "Feedback",
    "FeatureStore",
    "ModelMetric",
    "PrivacyConsent",
]
