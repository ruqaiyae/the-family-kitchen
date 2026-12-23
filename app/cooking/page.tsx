import type { Metadata } from "next";
import { CookingPage } from "@/components/CookingPage";

export const metadata: Metadata = { title: "Cooking · The Family Kitchen" };

export default function Page() {
  return <CookingPage />;
}
