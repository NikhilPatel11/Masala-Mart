import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  appName?: string;
  label?: string;
  variant?: 'storefront' | 'admin' | 'banner';
}

export function PWAInstallButton({
  appName = 'MasalaMart',
  label = 'Install App',
  variant = 'storefront',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonClasses =
    variant === 'admin'
      ? 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#EAB308] text-[#1A1A0A] hover:bg-[#FACC15] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : variant === 'banner'
      ? 'inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#156B3F] text-white hover:bg-[#0F5230] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#156B3F]/30 text-[#156B3F] bg-[#E8F4ED] hover:bg-[#D5ECDF] transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={buttonClasses}>
        <Download className="w-3.5 h-3.5" />
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Install ${appName}`}
        >
          <div className="fixed inset-0 bg-[#11221A]/50 backdrop-blur-[1px]" onClick={() => setShowGuide(false)} />
          <div className="relative z-10 w-full max-w-sm bg-white border border-[#E0E7E2] rounded-2xl p-6 space-y-4 animate-mm-pop-up">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    variant === 'admin' ? 'bg-[#0F301E] text-[#EAB308]' : 'bg-[#156B3F] text-white'
                  }`}
                >
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#11221A]">
                    Install {appName}
                  </h3>
                  <p className="text-xs text-[#52645B]">Add to your home screen or desktop</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 text-[#52645B] hover:text-[#11221A] cursor-pointer"
                aria-label="Close install instructions"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-[#34463D] space-y-2 list-decimal list-inside leading-relaxed">
                <li>Tap the <strong>Share</strong> icon in Safari.</li>
                <li>Scroll down and choose <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch {appName} like a native app.</li>
              </ol>
            ) : (
              <ol className="text-sm text-[#34463D] space-y-2 list-decimal list-inside leading-relaxed">
                <li>Open your browser menu (three dots or address-bar install icon).</li>
                <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                <li>Confirm to launch {appName} full-screen anytime.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-lg bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-18 md:bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-lg bg-[#9A6700] px-3.5 py-2 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline mode — showing cached storefront data.</span>
    </div>
  );
}
