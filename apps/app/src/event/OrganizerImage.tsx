import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  StyleSheet,
  View,
  type ImageResizeMode,
  type ImageStyle,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { api } from "#src/api/app-session.ts";
import { useReturn } from "#src/api/use-fresh.ts";
import { createImageUrls } from "#src/event/organizer-images.ts";
import { useReduceMotion } from "#src/motion/settings.ts";
import { Bone } from "#src/motion/Skeleton.tsx";
import { beat, ease, nativeDriver } from "#src/motion/timing.ts";

/** The app's one store of signed image URLs, read through the player's session. */
const urls = createImageUrls((request) => api.session.request(request));

type Address = string | null | undefined;

/** Where the picture can be read: undefined while asked, null when it cannot be had. */
function useAddress(eventId: string, imageId: string) {
  const [address, setAddress] = useState<Address>(() => urls.known(eventId, imageId)?.url);
  const here = useRef(true);
  const ask = useCallback(async () => {
    const answer = await urls.read(eventId, imageId);
    if (here.current) setAddress(answer?.url ?? null);
  }, [eventId, imageId]);
  useEffect(() => {
    here.current = true;
    void ask();
    return () => {
      here.current = false;
    };
  }, [ask]);
  const lose = useCallback(() => setAddress(null), []);
  return { address, ask, lose };
}

/**
 * Bones until the picture is here, then the picture in their place. One that was on the screen before is there at once.
 * For a picture of the public door, which has its own address (`publicPicturePath`), its caller draws the fallback.
 */
export function Arriving({
  address,
  resizeMode,
  onLost,
}: Readonly<{ address: string | undefined; resizeMode: ImageResizeMode; onLost: () => void }>) {
  const moves = useReduceMotion() === false;
  const [there, setThere] = useState(() => address !== undefined && urls.wasDrawn(address));
  const [shown] = useState(() => new Animated.Value(there ? 1 : 0));
  const arrive = () => {
    if (address !== undefined) urls.drew(address);
    Animated.timing(shown, {
      toValue: 1,
      duration: moves ? beat.arrive : 0,
      easing: ease.out,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    }).start(() => setThere(true));
  };
  const leaving = shown.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  return (
    <>
      {there ? null : (
        <Animated.View style={[s.whole, { opacity: leaving }]}>
          <Bone height="100%" radius={0} />
        </Animated.View>
      )}
      {address === undefined ? null : (
        <Animated.Image
          source={{ uri: address }}
          resizeMode={resizeMode}
          // Android would unpack a large photo at its full size first.
          resizeMethod="resize"
          fadeDuration={0}
          accessible={false}
          importantForAccessibility="no"
          onLoad={arrive}
          onError={onLost}
          style={[s.whole, { opacity: shown }]}
        />
      )}
    </>
  );
}

type Props = Readonly<{
  eventId: string | null | undefined;
  imageId: string | null | undefined;
  label: string;
  style: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
  fallback?: ReactNode;
}>;

function Asked({
  eventId,
  imageId,
  label,
  style,
  resizeMode = "cover",
  fallback,
}: Props & Readonly<{ eventId: string; imageId: string }>) {
  const { address, ask, lose } = useAddress(eventId, imageId);
  useReturn(() => (address === null ? ask() : undefined));
  if (address === null) return <>{fallback}</>;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[s.box, style as StyleProp<ViewStyle>]}
    >
      <Arriving address={address} resizeMode={resizeMode} onLost={lose} />
    </View>
  );
}

/**
 * An organizer's image (ADR-829): a logo, a banner, a map, a slide or card picture, game art or a vote option's icon,
 * read through the event's image door. Its box shows bones until it is here, and the picture fades in once. Whenever it
 * cannot be had (no image id, no bucket, a refusal, no network, a broken file) it draws `fallback`, Questify's own art,
 * and asks once more when the app or the connection is back. `label` is the holder's own words (a slide's title, an
 * option's text), so a screen reader says what the picture is.
 */
export function OrganizerImage({ eventId, imageId, fallback = null, ...look }: Props) {
  if (eventId == null || imageId == null) return <>{fallback}</>;
  const asked = { eventId, imageId, fallback, ...look };
  return <Asked key={`${eventId}/${imageId}`} {...asked} />;
}

const s = StyleSheet.create({
  box: { overflow: "hidden" },
  whole: { ...StyleSheet.absoluteFill, width: "100%", height: "100%" },
});
