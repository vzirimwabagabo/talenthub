import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui";

const NOTICE_KEY = "talenthub-cookie-notice-seen";

export default function CookieNotice() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      setOpen(window.localStorage.getItem(NOTICE_KEY) !== "yes");
    } catch {
      setOpen(true);
    }
  }, []);

  function dismiss() {
    try {
      window.localStorage.setItem(NOTICE_KEY, "yes");
    } catch {
      // Keep the notice dismissible when browser storage is unavailable.
    }
    setOpen(false);
  }

  function reopen() {
    try {
      window.localStorage.removeItem(NOTICE_KEY);
    } catch {
      // The notice can still be opened for this visit.
    }
    setOpen(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={reopen}
        className="fixed bottom-4 left-4 z-40 rounded-full border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-lg hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        aria-expanded={open}
      >
        Cookie information
      </button>

      {open && (
        <section
          role="region"
          aria-label="Cookie information"
          className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white p-4 shadow-[0_-8px_30px_rgba(15,23,42,0.12)] sm:bottom-4 sm:left-4 sm:right-auto sm:max-w-lg sm:rounded-2xl sm:border"
        >
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-bold text-slate-950">Cookies at TalentHub</h2>
              <p className="mt-1 text-sm leading-5 text-slate-600">
                We use an essential, secure cookie to keep your account signed in and protect your session. We do not use advertising or analytics cookies.
                {" "}<Link to="/privacy" className="font-semibold text-brand-700 underline underline-offset-2">Read our privacy notice</Link>.
              </p>
            </div>
            <Button type="button" size="sm" variant="secondary" onClick={dismiss} aria-label="Close cookie information">
              Got it
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
