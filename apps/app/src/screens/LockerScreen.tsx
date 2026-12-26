import { useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { usePlayer, type Me } from "#src/auth/player.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Segmented } from "#src/components/Segmented.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { CharacterStage } from "#src/screens/CharacterStage.tsx";
import { isOn, shelfOf, type Kind, type Locker } from "#src/screens/locker-shelf.ts";
import { LockerTile } from "#src/screens/LockerTile.tsx";
import { BAR, LookBar } from "#src/screens/LookBar.tsx";
import { StageDesk, useDeskColumn, useDeskRoom } from "#src/screens/StageDesk.tsx";
import { useFitting, useLocker, type Fitting } from "#src/screens/use-locker.ts";
import { useUnsaved } from "#src/screens/use-unsaved.ts";

const GAP = 10;
/** The least a tile needs for its words, at the size they are set in. */
const LEAST = { character: 98, frame: 98, title: 130 } as const satisfies Record<Kind, number>;

/** Three equal columns on a phone, two on a small one or with large words, more where there is room. */
function useTiles(kind: Kind) {
  const room = useDeskColumn();
  const larger = Math.min(1.6, Math.max(1, useWindowDimensions().fontScale));
  const most = kind === "title" ? 3 : 5;
  const fit = Math.floor((room + GAP) / (LEAST[kind] * larger + GAP));
  const columns = Math.min(most, Math.max(1, fit));
  const width = Math.floor((room - GAP * (columns - 1)) / columns);
  return { width, size: Math.min(74, Math.round(width * 0.6)) };
}

/** The outline of the shelf: six tiles, as they will stand. */
function Outline({ kind }: Readonly<{ kind: Kind }>) {
  const { width, size } = useTiles(kind);
  return (
    <Loading>
      <View style={s.shelf}>
        {Array.from({ length: 6 }, (_, tile) => (
          <Bone key={tile} width={width} height={kind === "title" ? 80 : size + 82} radius={18} />
        ))}
      </View>
    </Loading>
  );
}

function Shelf({
  kind,
  locker,
  fresh,
  fitting,
}: Readonly<{ kind: Kind; locker: Locker; fresh: ReadonlySet<string>; fitting: Fitting }>) {
  const { width, size } = useTiles(kind);
  const { chosen, shown, held, choose } = fitting;
  return (
    <Enter key={kind} rise={10} style={s.shelf}>
      {shelfOf(kind, locker).map((thing) => (
        <LockerTile
          key={thing.key}
          kind={kind}
          thing={thing}
          face={shown}
          width={width}
          size={size}
          on={held === null && isOn(kind, thing, chosen)}
          held={held?.key === thing.key}
          fresh={fresh.has(thing.key)}
          onPress={() => choose(kind, thing)}
        />
      ))}
    </Enter>
  );
}

function FittingRoom({ me }: Readonly<{ me: Me }>) {
  const { t } = useI18n();
  const [kind, setKind] = useState<Kind>("character");
  const locker = useLocker();
  const fitting = useFitting(me, locker.data);
  const room = useDeskRoom();
  useUnsaved(fitting.changed && !fitting.busy, fitting.putDown);
  return (
    <StageDesk
      title={t("locker.title")}
      back="/profile"
      room={room}
      stage={<CharacterStage room={room} look={fitting.shown} />}
      top={
        <Segmented
          label={t("locker.title")}
          choices={[
            { id: "character", label: t("locker.character") },
            { id: "frame", label: t("locker.frame") },
            { id: "title", label: t("locker.titleTab") },
          ]}
          chosen={kind}
          onChoose={setKind}
        />
      }
      pull={locker}
      kept={BAR}
      bar={<LookBar fitting={fitting} me={me} />}
    >
      <Loaded read={locker} outline={<Outline kind={kind} />} size="section">
        {(data) => <Shelf kind={kind} locker={data} fresh={locker.fresh} fitting={fitting} />}
      </Loaded>
    </StageDesk>
  );
}

/**
 * My locker (FR-706, FR-707): the player's character on its stage and, in front of it, everything there is to wear. A tap
 * puts a thing on at once; what still waits can be held up too, and says where it waits.
 */
export function LockerScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me : undefined;
  if (me !== undefined) return <FittingRoom key={me.id} me={me} />;
  return (
    <Screen title={t("locker.title")} back="/profile" scroll>
      <ProfileGate />
    </Screen>
  );
}

const s = StyleSheet.create({ shelf: { flexDirection: "row", flexWrap: "wrap", gap: GAP } });
