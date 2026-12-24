# Architecture
- SolaraHub edge functions share caller validation in `supabase/functions/_shared/solaraAccess.ts`; resolve the registered link with caller-scoped access before any external query or player write.
