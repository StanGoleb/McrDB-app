import Link from "next/link"
import MapWrapper from "@/app/components/MapWrapper"
import McrTilesWrapper from "@/app/components/McrTilesWrapper"

export default function Home() {
  return (
    <main className="text-center">
      <h1 className="text-3xl font-bold">Welcome to MCRDb</h1>
      <MapWrapper />
      <McrTilesWrapper />
    </main>
  )
}