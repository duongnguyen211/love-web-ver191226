import { isOpen } from "@/lib/auth";
import BookApp from "./BookApp";
import Unlock from "./Unlock";
export const dynamic = "force-dynamic";
export default async function Page() {
  return (await isOpen()) ? <BookApp /> : <Unlock />;
}
