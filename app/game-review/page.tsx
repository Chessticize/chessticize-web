import { redirect } from "next/navigation"

/** Analysis now opens on the Games view of the hub (Games | Openings | Puzzles). */
export default function GameReviewPage() {
  redirect("/games")
}
