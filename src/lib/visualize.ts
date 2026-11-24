/** Decide which AI preview options a product supports, from its category/tags/title. */
export type VisualizeCapability = { tryOn: boolean; room: boolean };

const FASHION = /(shirt|t-?shirt|top|blouse|dress|gown|kurta|kurti|saree|sari|lehenga|jean|denim|trouser|pant|short|skirt|jacket|coat|blazer|hoodie|sweater|sweatshirt|suit|shoe|sneaker|heel|sandal|boot|slipper|loafer|footwear|watch|sunglass|eyewear|glasses|hat|cap|scarf|handbag|purse|bag|backpack|jewel|necklace|earring|bracelet|ring |apparel|clothing|fashion|wear|outfit|saree|ethnic|lingerie|innerwear|activewear)/i;

const ROOM = /(sofa|couch|chair|table|desk|bed|mattress|wardrobe|shelf|shelving|cabinet|rug|carpet|curtain|lamp|light|chandelier|mirror|clock|vase|planter|decor|painting|art|furniture|tv|television|refrigerator|fridge|washing machine|washer|microwave|oven|air ?conditioner|\bac\b|cooler|heater|fan|purifier|vacuum|dishwasher|appliance|speaker|soundbar|home|kitchen|living|bedroom|bathroom|storage|organizer)/i;

/** Things that are never worn, even when listed under fashion/apparel. */
const NOT_WORN = /(blanket|throw|box|pillow|pillowcase|cushion|mug|cup|tumbler|bottle|poster|canvas|print|frame|sticker|towel|tote|case|cover|ornament|candle|puzzle|notebook|journal|book|card|coaster|mat|rug|curtain|sheet|duvet|quilt|bed)/i;

export const visualizeCapability = (
  title: string,
  category?: string,
  tags: string[] = [],
): VisualizeCapability => {
  const hay = [title, category, ...tags].filter(Boolean).join(" ");
  const tryOn = !NOT_WORN.test(title) && FASHION.test(hay);
  const room = !tryOn && ROOM.test(hay);
  return { tryOn, room };
};
