import type { Metadata } from "next";
import { AddRecipePage } from "@/components/AddRecipePage";

export const metadata: Metadata = { title: "Add a recipe · The Family Kitchen" };

export default function Page() {
  return <AddRecipePage />;
}
