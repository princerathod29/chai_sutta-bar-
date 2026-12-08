import { Suspense } from 'react';
import { CustomerOrderApp } from '@/components/order/CustomerOrderApp';

export default function OrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-stone-50 text-sm text-stone-500">
          Loading table menu...
        </div>
      }
    >
      <CustomerOrderApp />
    </Suspense>
  );
}
