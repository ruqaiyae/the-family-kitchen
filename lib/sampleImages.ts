// Photos for the guest sample family's recipes. They ship with the site; a sample recipe stores
// "sample/<key>" as its photo. Photos for real families will come from storage with Add recipe.
import type { StaticImageData } from "next/image";
import applePie from "@/images/recipes/apple-pie.jpg";
import bbqChicken from "@/images/recipes/bbq-chicken.jpg";
import butterChicken from "@/images/recipes/butter-chicken.jpg";
import buttermilkPancakes from "@/images/recipes/buttermilk-pancakes.jpg";
import chickenBiryani from "@/images/recipes/chicken-biryani.jpg";
import chickenPaella from "@/images/recipes/chicken-paella.jpg";
import cobbSalad from "@/images/recipes/cobb-salad.jpg";
import cottagePie from "@/images/recipes/cottage-pie.jpg";
import cucumberRaita from "@/images/recipes/cucumber-raita.jpg";
import fishTacos from "@/images/recipes/fish-tacos.jpg";
import greekSalad from "@/images/recipes/greek-salad.jpg";
import gulabJamun from "@/images/recipes/gulab-jamun.jpg";
import kebabPlatter from "@/images/recipes/kebab-platter.jpg";
import masalaDosa from "@/images/recipes/masala-dosa.jpg";
import ratatouille from "@/images/recipes/ratatouille.jpg";
import roganJosh from "@/images/recipes/rogan-josh.jpg";
import samosaChaat from "@/images/recipes/samosa-chaat.jpg";
import smashBurgers from "@/images/recipes/smash-burgers.jpg";
import spaghettiPomodoro from "@/images/recipes/spaghetti-pomodoro.jpg";

const SAMPLE_IMAGES: Record<string, StaticImageData> = {
  "apple-pie": applePie,
  "bbq-chicken": bbqChicken,
  "butter-chicken": butterChicken,
  "buttermilk-pancakes": buttermilkPancakes,
  "chicken-biryani": chickenBiryani,
  "chicken-paella": chickenPaella,
  "cobb-salad": cobbSalad,
  "cottage-pie": cottagePie,
  "cucumber-raita": cucumberRaita,
  "fish-tacos": fishTacos,
  "greek-salad": greekSalad,
  "gulab-jamun": gulabJamun,
  "kebab-platter": kebabPlatter,
  "masala-dosa": masalaDosa,
  ratatouille,
  "rogan-josh": roganJosh,
  "samosa-chaat": samosaChaat,
  "smash-burgers": smashBurgers,
  "spaghetti-pomodoro": spaghettiPomodoro,
};

export function imageFor(path: string | null): StaticImageData | null {
  if (!path?.startsWith("sample/")) return null;
  return SAMPLE_IMAGES[path.slice("sample/".length)] ?? null;
}
