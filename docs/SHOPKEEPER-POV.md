# Shopkeeper POV

## Try a match

Use a desktop browser with WebGL 2 and a landscape viewport of at least 1200 × 680. On the Fruit Market home screen, select **Shopkeeper POV**, choose **Play vs computers**, pick a Shopkeeper and start the game. You can also switch from **Tabletop** during a match.

- Play normally to buy, place offers, price fruit and follow the Rush. The existing controls stay aligned with the table.
- Choose **Look up** to clear the controls and see the other stalls. Move the pointer or use the arrow keys to look around. Home centres the camera. **Back to play** or Escape restores the board. Play continues while you look around. A phase change brings the board back.
- Choose **Tabletop** for the overhead camera. The browser remembers your choice separately from a saved game. Phones and small screens keep their normal layout.
- **Lite graphics** lowers resolution, removes dynamic shadows and limits animation to 24 frames per second. Reduced motion keeps the view steady and changes poses without animated transitions.

## Visual direction

In the [Draw a Lie trailer](https://www.youtube.com/watch?v=IpYDIPNWr6M), the foreground hands establish the player's seat. The eyes and head turns across the table help the viewer follow the action. In Fruit Market, the public gesture is a purchase, an offer or a sale. A private choice of price produces no reaction.

The models are original articulated Three.js meshes. The eight [printed Shopkeeper cards](../public/tabletop/cards) supply the silhouettes, clothing colours and identifying details.

| Card | Shopkeeper | Visible details |
| --- | --- | --- |
| S01 | Rosa | Red flower, headband and apron |
| S02 | Uncle Benny | Cap, beard and red nose |
| S03 | Ah Chen | Bun, hairpin and gold fasteners |
| S04 | Saleh | Round spectacles, striped cap and blue tie |
| S05 | Raj | Brown hat, moustache and waistcoat |
| S06 | Kiki | Yellow earrings, headband and coral shirt |
| S07 | Pak Din | Conical hat, white moustache and green shirt |
| S08 | Farah | Brown hijab and blue sleeves |

## Implementation notes

- The [POV module](../src/ui/tabletop/pov) is loaded when selected. The controller still runs the match. The camera reads public stall markers, current receipts and the same printed faces as the player's board. It has no access to rival price drafts.
- The player's sleeves and hands follow the selected card. To see that character's face, put them in another seat. The cast follows the seating order, including when passing the device.
- The close view represents up to 20 visible fruit pieces and a fan of up to four cards. Use the play view for full counts, card inspection and all actions.
- [Focused tests](../tests/shopkeeperPov.test.ts) check card identities, camera framing for two through six stalls and finite transforms for all eight characters. For a visual check, switch cameras during a buy, reopen the board after looking up, and compare rival books before and after the bell.
