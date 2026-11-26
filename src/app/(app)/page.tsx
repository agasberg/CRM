import { redirect } from "next/navigation";

/** Front page. Will become the "I dag" dashboard in phase 4. */
export default function Home() {
  redirect("/kunder");
}
