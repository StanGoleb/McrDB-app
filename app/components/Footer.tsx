import Link from "next/link"
import { DATA_DOI } from "./Citation"

export default function Footer() {
    return (
        <footer className="w-full py-4 text-sm text-center border-t text-muted-foreground">
            &copy; {new Date().getFullYear()} MCRDb · Data release{" "}
            <a className="underline-offset-4 hover:underline" href={`https://doi.org/${DATA_DOI}`}>doi:{DATA_DOI}</a>
            {" "}· <Link className="underline-offset-4 hover:underline" href="/docs#cite">How to cite</Link>
        </footer>
    )
}
