# Import all ORM models so Alembic metadata includes every table.
from app.modules.administration.models import (  # noqa: F401
    FeatureFlag,
    PlatformIncident,
    SupportAccessGrant,
    SupportTicket,
)
from app.modules.analytics.models import AnalyticsEvent  # noqa: F401
from app.modules.audit.models import AuditLog, IdempotencyRecord  # noqa: F401
from app.modules.bookings.models import (  # noqa: F401
    BookingRequest,
    Patient,
    PatientContactConsent,
)
from app.modules.clinics.models import (  # noqa: F401
    Clinic,
    ClinicInvitation,
    ClinicMembership,
    ClinicOperatingHour,
    ClinicScheduleException,
    ClinicSetting,
)
from app.modules.identity.models import (  # noqa: F401
    AuthSession,
    DeviceToken,
    PlatformAdminMembership,
    User,
    VerificationToken,
)
from app.modules.notifications.models import (  # noqa: F401
    NotificationMessage,
    NotificationTemplate,
    OutboxEvent,
)
from app.modules.patient_access.models import PatientTrackingToken  # noqa: F401
from app.modules.queue_engine.models import QueueEntry, QueueSession  # noqa: F401
