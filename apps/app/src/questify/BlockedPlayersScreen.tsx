import type { BlockedPlayer } from "@questify/shared";
import { api } from "#src/api/app-session.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { Avatar } from "#src/components/Avatar.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { readBlocks } from "#src/questify/blocks-api.ts";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { useBlock } from "#src/questify/use-block.ts";
import { useRead } from "#src/questify/use-read.ts";

function BlockedRow({
  player: { avatar, username },
  onUnblocked,
}: Readonly<{ player: BlockedPlayer; onUnblocked: () => void }>) {
  const { t } = useI18n();
  const { busy, undo } = useBlock(username, onUnblocked);
  return (
    <Row
      lead={<Avatar name={avatar} username={username} size={44} />}
      title={isolatedLtr(`@${username}`)}
      end={
        <Button
          kind="text"
          label={t("block.undo")}
          accessibilityLabel={`${t("block.undo")} @${username}`}
          busy={busy}
          onPress={undo}
        />
      }
    />
  );
}

function Own() {
  const { t } = useI18n();
  const read = useRead(() => readBlocks(api.session), []);
  return (
    <Screen title={t("block.list")} back="/settings/account" scroll pull={read}>
      <Loaded read={read} rows={3}>
        {(blocks) =>
          blocks.length === 0 ? (
            <StateView pose="stand" title={t("block.empty")} />
          ) : (
            <Rows>
              {blocks.map((player) => (
                <BlockedRow key={player.username} player={player} onUnblocked={read.retry} />
              ))}
            </Rows>
          )
        }
      </Loaded>
    </Screen>
  );
}

/** Settings → Blocked players (FR-1415, T-705): the players this player blocked, each with Unblock. */
export function BlockedPlayersScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  if (state.status === "signed_in") return <Own />;
  return (
    <Screen title={t("block.list")} back="/settings/account" scroll>
      <ProfileGate />
    </Screen>
  );
}
