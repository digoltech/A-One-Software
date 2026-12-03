import Image from "next/image";
import { Banknote } from "lucide-react";

type MethodKind = "CASH" | "UPI" | "CARD" | "BANK_TRANSFER" | "OTHER";

const METHOD_ASSET: Partial<
  Record<MethodKind, { src: string; width: number; height: number }>
> = {
  UPI: { src: "/icons/payment/upi.svg", width: 40, height: 15 },
  BANK_TRANSFER: { src: "/icons/payment/bank.svg", width: 17, height: 17 },
  CARD: { src: "/icons/payment/card.svg", width: 17, height: 17 },
  OTHER: { src: "/icons/payment/other.svg", width: 17, height: 17 },
};

/**
 * Renders the branded payment/refund method badge (UPI, Bank, Card, Cash).
 */
export function PaymentMethodLogo({ method }: { method: MethodKind }) {
  const asset = METHOD_ASSET[method];
  if (asset) {
    return (
      <span
        className={`pay-method-logo is-${method.toLowerCase()}`}
        aria-hidden="true"
      >
        <Image
          src={asset.src}
          alt=""
          width={asset.width}
          height={asset.height}
        />
      </span>
    );
  }
  return (
    <span className="pay-method-logo is-cash" aria-hidden="true">
      <Banknote size={16} strokeWidth={2} />
    </span>
  );
}
