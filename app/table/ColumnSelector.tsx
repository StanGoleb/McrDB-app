import * as React from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu"

// Domyślnie pokazuj minimalny zestaw; dynamiczne kolumny mmseqs użytkownik włączy w selektorze.
const DEFAULT_COLUMNS = ["protein_id"]

export function ColumnSelector({
  allColumns,
  selected,
  onChange,
}: {
  allColumns: string[]
  selected: string[]
  onChange: (cols: string[]) => void
}) {
  // Renderuj w dokładnie takiej kolejności jak dostajemy w props (bez sortowania)
  const cols = allColumns

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="text-xs px-2 py-1">
          Select columns
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80 p-2 max-h-[70vh] overflow-auto">
        {cols.map((col) => (
          <DropdownMenuCheckboxItem
            key={col}
            checked={selected.includes(col)}
            onCheckedChange={(checked) => {
              const newSelected = checked ? [...selected, col] : selected.filter((c) => c !== col)

              // zachowaj bieżącą kolejność z `cols`
              onChange(cols.filter((c) => newSelected.includes(c)))
            }}
            onSelect={(e) => e.preventDefault()} // Prevent menu from closing
          >
            {col}
          </DropdownMenuCheckboxItem>
        ))}
        <div className="flex gap-2 mt-2">
          <Button
            variant="ghost"
            size="sm"
            className="text-xs px-2 py-1"
            onClick={() => onChange(cols)}
          >
            Select all
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-xs px-2 py-1"
            onClick={() => onChange([])}
          >
            Clear all
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
