'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function RegisterRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/login');
  }, [router]);

  return (
    <div className="mx-auto max-w-md px-4 py-14 text-center text-sm text-[#4B5563]">
      Redirecting to Google Sign-In &amp; Hostel Room Onboarding...
    </div>
  );
}
