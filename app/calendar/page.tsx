import type { Metadata } from "next";
import { CalendarPage } from "@/components/CalendarPage";

export const metadata: Metadata = { title: "Meal Calendar · The Family Kitchen" };

export default function Page() {
  return <CalendarPage />;
}
