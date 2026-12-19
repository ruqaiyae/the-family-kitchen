import type { Metadata } from "next";
import { HomePage } from "@/components/HomePage";

export const metadata: Metadata = { title: "The Family Kitchen" };

export default function Page() {
  return <HomePage />;
}
