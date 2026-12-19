import type { Metadata } from "next";
import { GroceriesPage } from "@/components/GroceriesPage";

export const metadata: Metadata = { title: "Groceries · The Family Kitchen" };

export default function Page() {
  return <GroceriesPage />;
}
