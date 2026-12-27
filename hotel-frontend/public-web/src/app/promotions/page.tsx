import { permanentRedirect } from "next/navigation";

export default function LegacyPromotionsPage() {
  permanentRedirect("/dynamic/promotions");
}
