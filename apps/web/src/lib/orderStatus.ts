import type { CustomerOrderStatus } from '@nightbite/domain-types';

export interface CustomerOrderStatusMeta {
  label: string;
  shortNote: string;
  badgeClass: string;
}

export function getCustomerOrderStatusMeta(
  status: CustomerOrderStatus | string,
  assignedRiderName?: string,
): CustomerOrderStatusMeta {
  switch (status) {
    case 'PAYMENT_PENDING':
      return {
        label: 'Payment Pending',
        shortNote: 'Complete payment or switch to Cash on Delivery',
        badgeClass: 'bg-[#FEF3C7] text-[#92400E]',
      };
    case 'CONFIRMED':
      return {
        label: 'Order Placed',
        shortNote: assignedRiderName
          ? `Confirmed · Runner ${assignedRiderName} assigned`
          : 'Received at hostel desk · Waiting Ready for Pickup',
        badgeClass: 'bg-[#FEF7E6] text-[#B45309]',
      };
    case 'IN_PREPARATION':
      return {
        label: 'Preparing',
        shortNote: assignedRiderName
          ? `Packing order · Runner ${assignedRiderName} assigned`
          : 'Packing your order at hostel desk',
        badgeClass: 'bg-[#FEF7E6] text-[#B45309]',
      };
    case 'READY_FOR_PICKUP':
      return {
        label: 'Ready for Pickup',
        shortNote: assignedRiderName
          ? `Packed & waiting for runner ${assignedRiderName}`
          : 'Packed at hostel desk · Assigning delivery runner',
        badgeClass: 'bg-[#E0F2FE] text-[#0369A1]',
      };
    case 'OUT_FOR_DELIVERY':
      return {
        label: 'Out for Delivery',
        shortNote: assignedRiderName
          ? `${assignedRiderName} is on the way to your hostel room`
          : 'Delivery runner is on the way to your room',
        badgeClass: 'bg-[#EEEDFC] text-[#4B3ED4]',
      };
    case 'DELIVERED':
      return {
        label: 'Delivered',
        shortNote: 'Handover OTP verified · Enjoy your order!',
        badgeClass: 'bg-[#DCFCE7] text-[#15803D]',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        shortNote: 'This order was cancelled',
        badgeClass: 'bg-[#FEE2E2] text-[#DC2626]',
      };
    case 'FAILED_REFUNDED':
      return {
        label: 'Refunded / Failed',
        shortNote: 'Order could not be completed',
        badgeClass: 'bg-[#FEE2E2] text-[#DC2626]',
      };
    default:
      return {
        label: String(status).replace(/_/g, ' '),
        shortNote: 'Order status updated',
        badgeClass: 'bg-[#F4F5FA] text-[#475069]',
      };
  }
}
