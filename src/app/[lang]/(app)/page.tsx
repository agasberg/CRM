import { redirect } from "next/navigation";

/** Front page: the "I dag" dashboard. */
export default function Home() {
  redirect("/i-dag");
}
