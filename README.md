# Closet

**A wardrobe app for the whole household, on your own server.**

Photograph your clothes. Closet removes the background and keeps each piece in your closet. Every morning, it picks an outfit for the weather. Each person in the house gets their own closet.

[![Watch the 45-second Closet video](docs/closet-launch-poster.jpg)](docs/closet-launch.mp4)

*Click the image to watch the 45-second video (with sound).*

![Build screen: today's pick, with a navy dress and black ballet flats](docs/images/build-light.png)

## What it does

- **Gives you an outfit every day.** The Build screen spins rows of headwear, tops, bottoms and shoes to today's pick. The pick suits the weather and skips what you wore recently.
- **Lets you change the pick fast.** Tap **Shuffle** for a new outfit, or swipe one row. Tap **See all** to choose a piece from a grid.
- **Removes photo backgrounds.** Take a photo on a plain background. Closet cuts out the piece in a few seconds.
- **Gives each person a closet.** Add as many people as you want. Each person has their own pieces, outfits and daily pick.
- **Knows dresses and abayas.** Pick a dress and the bottoms row clears. Outerwear can still go over it.
- **Finds any piece.** Search by name, sort by "not worn lately", and filter by category or style.
- **Logs what you wear.** Tap **Wear today**, and the next picks give that outfit a rest.
- **Works on a tablet and a phone.** Put a tablet in the closet for the daily pick. Use a phone to add clothes.

![See all: choose shoes from a grid](docs/images/see-all.png)

| Light or dark | Search your closet |
|---|---|
| ![Dark mode](docs/images/build-dark.png) | ![Search for "dress"](docs/images/closet-search.png) |

![Item detail: the photo and its tags](docs/images/item-detail.png)

<p align="center">
  <img src="docs/images/phone-build.png" width="30%" alt="Build on a phone">
  <img src="docs/images/phone-build-dark.png" width="30%" alt="Build on a phone, dark mode">
  <img src="docs/images/phone-closet.png" width="30%" alt="Closet on a phone">
</p>

## Quick start

You need Docker with Compose and about 3 GB of free memory for background removal.

```sh
git clone https://github.com/KhalidSharafEl-Din/Closet.git closet
cd closet
cp .env.example .env        # set LAT, LON, TZ and TEMP_UNIT
docker compose up -d --build
```

Open `http://<server-ip>:8530`. Closet asks for your name and shows a short tour.

The first photo downloads the background-removal model (about 170 MB, one time only).

## Keep it private

Closet has no passwords. Anyone who can reach it can use every profile. Keep it on your home network or behind a VPN such as Tailscale. Do not put it on the open internet.

## More details

The [guide](GUIDE.md) covers all settings, photo tips, tags, the daily-pick rules, Spotify, HTTPS, backups and development.

## Credits

This is a fork of [20cwaters/Closet](https://github.com/20cwaters/Closet). Issues and pull requests are welcome. Keep changes small, and run the checks in the [guide](GUIDE.md#development).

## License

[MIT](LICENSE)
