"use client";

import type { Language } from "@questify/shared";
import { useState } from "react";
import { Ago } from "#src/components/inbox/Ago.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { methodLabelOf, type FeedItem } from "#src/lib/control-room.ts";
import { handleOf } from "#src/lib/players.ts";
import { textFor } from "#src/lib/quests.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Button } from "#src/ui/Button.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** As many as stand beside the quests without outgrowing them. */
const FIRST = 10;

/** Who finished which quest, how and when: the newest first (FR-1024). `grown` hears that the rest was asked for. */
export function RoomFeed({
  language,
  feed,
  grown,
}: Readonly<{ language: Language; feed: readonly FeedItem[]; grown: () => void }>) {
  const t = useTranslator(language);
  const [all, setAll] = useState(false);
  if (feed.length === 0) {
    return <StateView title={t("control.feed.empty")} />;
  }
  const more = () => {
    setAll(true);
    grown();
  };
  return (
    <>
      <List>
        {feed.slice(0, all ? undefined : FIRST).map((item) => (
          <ListRow
            key={item.id}
            language={language}
            title={handleOf(item.username, language)}
            picture={
              <Avatar name={item.avatar} frame={item.frame} username={item.username} size={44} />
            }
            facts={[
              textFor(item.title, language),
              t(methodLabelOf(item.method)),
              <Ago key="ago" iso={item.at} language={language} />,
            ]}
          />
        ))}
      </List>
      {all || feed.length <= FIRST ? null : <Button onClick={more}>{t("tickets.more")}</Button>}
    </>
  );
}
