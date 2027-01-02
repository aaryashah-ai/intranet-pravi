import { ChevronDown, Ellipsis } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { MenuButton } from "@/shared/ui/menu-button";
import { OneAtATime } from "@/shared/ui/one-at-a-time";
import type { Actions } from "./use-actions";

/** Draws the choices for a candidate. The way forward is the only filled button. */
export function ActionButtons({ actions: { main, other, no, away = [], more = [] } }: { actions: Actions }) {
  return (
    <OneAtATime>
      {main ? (
        <Button variant="primary" onClick={main.onClick}>
          {main.label}
        </Button>
      ) : null}
      {other ? <Button onClick={other.onClick}>{other.label}</Button> : null}
      {no ? (
        <span className="pv-split">
          <Button variant="danger" onClick={no.onClick}>
            {no.label}
          </Button>
          {away.length ? (
            <MenuButton variant="danger" label={`Instead of ${no.label.toLowerCase()}`} items={away}>
              <ChevronDown className="size-4" />
            </MenuButton>
          ) : null}
        </span>
      ) : null}
      {more.length ? (
        <MenuButton label="More Actions" items={more}>
          <Ellipsis className="size-4" />
        </MenuButton>
      ) : null}
    </OneAtATime>
  );
}
