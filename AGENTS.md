# Architecture
- SolaraHub edge functions share caller validation in `supabase/functions/_shared/solaraAccess.ts`; resolve the registered link with caller-scoped access before any external query or player write.
- SkinProvider owns the theme mode; ThemeProvider delegates to it, and typed skinDefaults supplies all base tokens without reading active DOM styles. This prevents mixed modes and inherited custom palettes.

- Internal pages use PageContainer/PageHeader and shared controls; surface effects consume CSS variables, not utility-class selectors. This keeps existing skins consistent across screens.

- Skin drafts are local to the editor; preview uses the shared skin engine in an isolated document, and only saving commits them. This prevents previews from changing the active app.
