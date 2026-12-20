import React from "react";
import type { PluginId } from "../types/chat";

export const GoogleGLogo: React.FC<{ className?: string }> = ({
  className = "w-4 h-4",
}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export const PluginBrandIcon: React.FC<{
  pluginId: PluginId;
  className?: string;
}> = ({ pluginId, className = "w-5 h-5" }) => {
  switch (pluginId) {
    case "google-drive":
      return (
        <svg viewBox="0 0 87.3 78" className={className} aria-hidden="true">
          <path
            d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
            fill="#0066da"
          />
          <path
            d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z"
            fill="#00ac47"
          />
          <path
            d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
            fill="#ea4335"
          />
          <path
            d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
            fill="#00832d"
          />
          <path
            d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
            fill="#2684fc"
          />
          <path
            d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
            fill="#ffba00"
          />
        </svg>
      );

    case "google-calendar":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="2" y="3" width="20" height="19" rx="3" fill="#4285F4" />
          <rect x="5" y="7.5" width="14" height="11.5" rx="1.5" fill="#FFFFFF" />
          <rect x="6" y="1.5" width="2.2" height="3.5" rx="1" fill="#1967D2" />
          <rect x="15.8" y="1.5" width="2.2" height="3.5" rx="1" fill="#1967D2" />
          <path
            d="M19 15.5V19H15.5L19 15.5Z"
            fill="#EA4335"
          />
          <text
            x="12"
            y="16"
            textAnchor="middle"
            fontSize="7.5"
            fontWeight="700"
            fontFamily="sans-serif"
            fill="#1967D2"
          >
            31
          </text>
        </svg>
      );

    case "gmail":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="2" y="4" width="20" height="16" rx="3" fill="#EA4335" />
          <path d="M22 7l-10 7L2 7" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M2 17l6-5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <path d="M22 17l-6-5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case "google-docs":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M5 2h9l5 5v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Z" fill="#4285F4" />
          <path d="M14 2v5h5l-5-5Z" fill="#1967D2" />
          <rect x="7.5" y="10.5" width="9" height="1.6" rx="0.8" fill="#FFFFFF" />
          <rect x="7.5" y="14" width="9" height="1.6" rx="0.8" fill="#FFFFFF" />
          <rect x="7.5" y="17.5" width="6" height="1.6" rx="0.8" fill="#FFFFFF" />
        </svg>
      );

    case "google-sheets":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M5 2h9l5 5v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Z" fill="#0F9D58" />
          <path d="M14 2v5h5l-5-5Z" fill="#0B8043" />
          <rect x="7" y="10.5" width="10" height="8" rx="1" fill="none" stroke="#FFFFFF" strokeWidth="1.4" />
          <path d="M7 13.5h10M7 16h10M11.5 10.5v8" stroke="#FFFFFF" strokeWidth="1.2" />
        </svg>
      );

    case "google-forms":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M5 2h9l5 5v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Z" fill="#7248B9" />
          <path d="M14 2v5h5l-5-5Z" fill="#512DA8" />
          <circle cx="8" cy="11.5" r="1.1" fill="#FFFFFF" />
          <rect x="10.5" y="10.7" width="6" height="1.6" rx="0.8" fill="#FFFFFF" />
          <circle cx="8" cy="15" r="1.1" fill="#FFFFFF" />
          <rect x="10.5" y="14.2" width="6" height="1.6" rx="0.8" fill="#FFFFFF" />
          <circle cx="8" cy="18.5" r="1.1" fill="#FFFFFF" />
          <rect x="10.5" y="17.7" width="4.5" height="1.6" rx="0.8" fill="#FFFFFF" />
        </svg>
      );

    case "google-meet":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="2" y="5" width="14" height="14" rx="2.5" fill="#00897B" />
          <path d="M16 9.5 22 6v12l-6-3.5v-5Z" fill="#00AC47" />
          <path d="M2 5h10v7H2V5Z" fill="#2684FC" opacity="0.9" />
          <path d="M2 12h10v7H4.5A2.5 2.5 0 0 1 2 16.5V12Z" fill="#0066DA" />
          <path d="M12 5h1.5A2.5 2.5 0 0 1 16 7.5V12h-4V5Z" fill="#FFBA00" />
          <path d="M12 12h4v4.5a2.5 2.5 0 0 1-2.5 2.5H12v-7Z" fill="#00AC47" />
          <path d="M2 5h4L2 9V5Z" fill="#EA4335" />
        </svg>
      );

    case "youtube":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="2" y="4.5" width="20" height="15" rx="4" fill="#FF0000" />
          <path d="M10 9.2v5.6L15.2 12 10 9.2Z" fill="#FFFFFF" />
        </svg>
      );

    case "google-maps":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Z"
            fill="#EA4335"
          />
          <circle cx="12" cy="9" r="3" fill="#FFFFFF" />
          <path d="M12 2a7 7 0 0 0-5.4 2.55L12 9V2Z" fill="#4285F4" opacity="0.85" />
          <path d="M12 2v7l5.4-4.45A7 7 0 0 0 12 2Z" fill="#34A853" opacity="0.85" />
        </svg>
      );

    case "supabase":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="#3ECF8E"
            d="M13.35 21.65c-.55.7-1.68.32-1.7-.57l-.18-9.22h8.62c1.56 0 2.43 1.8 1.46 3.02l-8.2 6.77Z"
          />
          <path
            fill="#249361"
            d="M10.65 2.35c.55-.7 1.68-.32 1.7.57l.12 9.22H3.91c-1.56 0-2.43-1.8-1.46-3.02l8.2-6.77Z"
          />
        </svg>
      );

    case "vercel":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path fill="currentColor" d="M12 2 22 20H2L12 2Z" />
        </svg>
      );
  }
};
