#pragma once

#include <pebble.h>
#include "../../data/watch_data.h"
#include "../../data/marker_types.h"
#include "../../fonts/font_lookup.h"

// Renders configured numeric/Roman marker labels. Font resource lifetime
// remains owned by MarkerLayerState; this module only consumes the slot.
// Called by the dial and not from inside marker_layer_draw(): the system needs a lot of stack to draw with a
// custom font, and the 144x168 watches froze when it ran out.
void marker_text_draw(GContext *ctx, GPoint center, GRect screen, FontSlot *font_slot,
                      const WatchData *d, GColor color);
