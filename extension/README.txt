Clarity for Orion iOS

Makes webtoon and comic images sharper (up to 4K) on the device, blocks ads, popups and redirect links, lets you erase a watermark by drawing a box around it, and remembers where you stopped reading.

Use
1. Open a webtoon page and reload it once after installing.
2. Open the Clarity panel. The status at the top says whether the page is being enhanced.
3. Quality: 빠르게 (fastest), 기본 (default, 4K while you scroll), 정밀 (most detail, slower).
4. Watermark: tap 영역 선택, close the panel, drag a box around the watermark, then tap 지우기. 되돌리기 undoes the last removal.
5. Bookmarks: open the panel and tap 현재 위치 북마크. All bookmarks from every site are listed there; tap one to open it at the saved position.
6. Quiet view (조용한 화면 switch in the panel): on webtoon sites the branding, menus and ads disappear and only the pictures remain; tap the pictures for glass controls (previous/next chapter, auto-scroll, brightness). The site's home page becomes a quiet library with continue reading, bookmarks and search; 사이트 화면 보기 shows the site for 5 minutes. The tab title and the browser's address bar are not changed.
7. 작품 정보 (panel, or next to 목록 in the quiet view): the work you are reading with credits, status, official platform, rating, synopsis, original work, adaptations, similar works and sources, plus a question box. No key is needed: the information comes from AniList, Kitsu and Korean Wikipedia, and questions are answered from it. The 신작 button on that page lists Korean works that started within the last year and are getting attention now. If you add your own Anthropic API key (settings icon on that page), Clarity also researches official platforms and namu.wiki and answers any question without spoilers past your episode; usage is billed to that key.
8. If the site moves to a new address, just open the new address. Clarity recognises it as the same site and continues the chapter you were reading.
9. If something does not work, open 문제 해결 and include the diagnostic text when reporting it.

Ad, popup and redirect blocking works on every site; sites that show harmful-ad behaviour get the strict popup and redirect guard automatically. Allow Clarity on all websites in Orion's extension settings.

Image processing happens on the device; images are not uploaded anywhere. 작품 정보 sends the work name to AniList, Kitsu and Korean Wikipedia to look it up; with a key it also sends the work name, episode, page title and your question to Anthropic.

The change history is in docs/CHANGELOG.md of the source repository.
