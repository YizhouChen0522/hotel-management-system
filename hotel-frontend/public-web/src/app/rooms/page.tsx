import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { RoomCatalog } from "@/features/booking/RoomCatalog";
import { getPublicLocation } from "@/features/cms/public-cms";

export const dynamic = "force-dynamic";

export default async function RoomsPage() {
  const location = await getPublicLocation("zh-CN").catch(() => null);
  return (
    <>
      <Header hotelName={location?.hotelName} />
      <RoomCatalog />
      <Footer location={location} />
    </>
  );
}
