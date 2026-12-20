import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Bell, LogOut, MapPin, User, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { requestPushPermissionAndRegister } from '../lib/notifications';
import type { UserProfile } from '../types';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  user: { uid: string; displayName: string | null; email: string | null } | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isStaff: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onProfileSaved: (profile: UserProfile) => void;
}

export function AccountModal({
  open,
  onClose,
  user,
  profile,
  isAdmin,
  isStaff,
  onSignIn,
  onSignOut,
  onProfileSaved,
}: AccountModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile?.displayName || user?.displayName || '');
    setPhone(profile?.phone || '');
    setAddress(profile?.defaultAddress || '');
    setCity(profile?.defaultCity || 'Ahmedabad');
    setPincode(profile?.defaultPincode || '380009');
    setNotice('');
  }, [open, profile, user]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setNotice('');
    try {
      const payload = {
        uid: user.uid,
        displayName: displayName.trim().slice(0, 120) || user.displayName || 'Customer',
        email: (user.email || '').slice(0, 200),
        phone: phone.trim().slice(0, 24),
        defaultAddress: address.trim().slice(0, 400),
        defaultCity: city.trim().slice(0, 100),
        defaultPincode: pincode.trim().slice(0, 16),
        ...(typeof profile?.defaultLat === 'number' ? { defaultLat: profile.defaultLat } : {}),
        ...(typeof profile?.defaultLng === 'number' ? { defaultLng: profile.defaultLng } : {}),
        createdAt: profile?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'users', user.uid), payload, { merge: true });
      onProfileSaved({ ...payload, createdAt: profile?.createdAt || new Date().toISOString() });
      setNotice('Profile and saved delivery address updated.');
    } catch (err) {
      setNotice('Could not save profile right now.');
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Account">
      <div className="fixed inset-0 bg-[#11221A]/40 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md bg-white border border-[#E0E7E2] rounded-2xl p-6 space-y-5 animate-mm-pop-up">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#11221A]">
            {user ? 'Your Account' : 'Sign In / Sign Up'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#52645B] hover:bg-[#F1F5F2] cursor-pointer"
            aria-label="Close account modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!user ? (
          <div className="space-y-4 text-center py-2">
            <div className="w-12 h-12 rounded-full bg-[#E8F4ED] text-[#156B3F] mx-auto flex items-center justify-center">
              <User className="w-6 h-6" />
            </div>
            <p className="text-sm text-[#52645B] leading-relaxed">
              Sign in securely with Google to save delivery addresses, apply coupons, write reviews, and track orders in real time.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="w-full py-3 rounded-xl bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] transition-colors cursor-pointer"
            >
              Continue with Google
            </button>
          </div>
        ) : (
          <>
            <div className="p-3.5 rounded-xl bg-[#F8FAF8] border border-[#E0E7E2] text-xs space-y-0.5">
              <p className="font-semibold text-[#11221A] text-sm">{user.displayName || 'Customer'}</p>
              <p className="text-[#52645B]">{user.email}</p>
              <p className="text-[#156B3F] font-medium pt-1">
                Role: {isAdmin ? 'Store Owner (Admin)' : isStaff ? 'Delivery Partner' : 'Customer'}
              </p>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <p className="text-xs font-semibold text-[#11221A] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#156B3F]" />
                Saved Delivery Details
              </p>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Full Name"
                className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
              />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Mobile Number"
                className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
              />
              <textarea
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Default Delivery Address"
                className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
                />
                <input
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="PIN Code"
                  className="w-full px-3 py-2 text-sm border border-[#E0E7E2] rounded-lg"
                />
              </div>

              {notice && <p className="text-xs text-[#156B3F] font-medium">{notice}</p>}

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-lg bg-[#156B3F] text-white text-sm font-semibold hover:bg-[#0F5230] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Delivery Profile'}
              </button>
            </form>

            <div className="pt-3 border-t border-[#E0E7E2] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await requestPushPermissionAndRegister();
                  setNotice(res.message);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#156B3F] hover:underline cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                Enable order alerts
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B42318] hover:underline cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
