import { ExternalLink } from "lucide-react";
import { Badge } from "../ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { CONTACT_URL, type ContactSurface } from "../../lib/admin-surfaces";

type SurfaceCardsProps = {
  contact: ContactSurface | null;
};

export function SurfaceCards({ contact }: SurfaceCardsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <a
        href={CONTACT_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Card className="h-full transition-colors group-hover:border-primary/40">
          <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">contact.vientonorte.io</CardTitle>
            <Badge variant={contact?.ok === true ? "secondary" : "outline"}>
              {contact == null ? "…" : contact.ok === true ? "ok" : "NO DATO"}
            </Badge>
          </CardHeader>
          <CardContent>
            <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              Abrir subdominio
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </p>
          </CardContent>
        </Card>
      </a>
    </div>
  );
}
