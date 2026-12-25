import { describe, expect, it } from "vitest";
import { readMapPlace } from "#src/lib/map-place.ts";

const PLACE = { lat: "24.7136", lng: "46.6753" };

describe("the place in what was pasted", () => {
  it.each([
    "24.7136, 46.6753",
    "24.7136,46.6753",
    "  24.7136 46.6753 ",
    "(24.7136, 46.6753)",
    "24.71360° N, 46.67530° E",
    "٢٤٫٧١٣٦، ٤٦٫٦٧٥٣",
  ])("is the two numbers of %s", (pasted) => {
    expect(readMapPlace(pasted)).toEqual(PLACE);
  });

  it.each([
    "https://www.google.com/maps?q=24.7136,46.6753",
    "https://www.google.com/maps/search/?api=1&query=24.7136%2C46.6753",
    "https://www.google.com/maps/search/24.7136,+46.6753?entry=tts",
    "https://www.google.com/maps/@24.7136,46.6753,17z",
    "https://maps.google.com/?q=loc:24.7136,46.6753&z=17",
    "https://maps.apple.com/?ll=24.7136,46.6753&q=Oasis",
    "https://maps.apple.com/place?coordinate=24.7136%2c46.6753&name=Oasis%20Gate",
  ])("is read from %s", (pasted) => {
    expect(readMapPlace(pasted)).toEqual(PLACE);
  });

  it("is the pin of a link, not the middle of the map around it", () => {
    expect(
      readMapPlace(
        "https://www.google.com/maps/place/Oasis+Gate/@24.70,46.60,15z/data=!3m1!4b1!4m6!3m5!1s0x3e2f!8m2!3d24.7136!4d46.6753!16s",
      ),
    ).toEqual(PLACE);
  });

  it.each([
    "https://www.google.com/maps/dir/24.70,46.60/24.7136,46.6753/@24.75,46.65,13z/data=!3m1!4b1!4m2!4m1!3e0",
    "https://www.google.com/maps/dir//24.7136,46.6753",
    "https://www.google.com/maps/dir/24.70,46.60/24.71,46.64/24.7136,46.6753/data=!4m2!4m1!3e2?entry=ttu",
    "https://www.google.com/maps/dir/Old+Gate/24.7136,+46.6753/@24.75,46.65,13z/data=!4m9!4m8!1m5!1m1!1s0x3e2f!2m2!1d46.60!2d24.70!1m0!3e0",
    "https://www.google.com/maps/dir/Old+Gate/Oasis+Gate/@24.75,46.65,13z/data=!4m14!4m13!1m5!1m1!1s0x3e2f!2m2!1d46.60!2d24.70!1m5!1m1!1s0x3e30!2m2!1d46.6753!2d24.7136!3e0",
    "https://www.google.com/maps/dir/?api=1&origin=24.70,46.60&destination=24.7136%2C46.6753",
    "https://maps.apple.com/?saddr=24.70,46.60&daddr=24.7136,46.6753&ll=24.75,46.65",
    "https://maps.apple.com/directions?source=24.70,46.60&destination=24.7136,46.6753&mode=driving",
  ])("is where the directions of %s lead", (pasted) => {
    expect(readMapPlace(pasted)).toEqual(PLACE);
  });

  it("keeps the south and the west, and no more digits than a map needs", () => {
    expect(readMapPlace("33.8688° S, 151.2093° E")).toEqual({ lat: "-33.8688", lng: "151.2093" });
    expect(readMapPlace("-22.90684670, -43.17289650")).toEqual({
      lat: "-22.906847",
      lng: "-43.172897",
    });
    expect(readMapPlace("0, 0")).toEqual({ lat: "0", lng: "0" });
  });

  it.each([
    "",
    "https://maps.app.goo.gl/x7Kf2abC9",
    "https://maps.apple/p/3Fq8abcd",
    "https://www.google.com/maps/place/Oasis+Gate",
    "24.7136",
    "Diriyah, the old town",
    "95, 46",
    "24.7136, 200",
    "https://www.google.com/maps?q=24.7136,1234",
    "https://www.google.com/maps/dir/Old+Gate/Oasis+Gate/@24.75,46.65,13z",
    "https://www.google.com/maps/dir/24.70,46.60/Oasis+Gate/@24.75,46.65,13z",
    "https://www.google.com/maps/dir/?api=1&origin=24.70,46.60&destination=Oasis+Gate",
    "https://maps.apple.com/?saddr=24.70,46.60&daddr=Oasis%20Gate&ll=24.75,46.65",
  ])("is not there in %j", (pasted) => {
    expect(readMapPlace(pasted)).toBeNull();
  });
});
