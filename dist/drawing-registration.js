// Pixel coordinates refer to the deskewed scan crops in drawings/.
// The world datum is the deck crown, except in the anchor elevation
// where the PP97 intermediate chord is the horizontal reference.
export const drawingViews={
  tower:{width:148,height:660,u:74,v:627,pixelsPerMetre:(627-13)/120},
  profile:{width:288,height:663,u:143.5,v:630.5,pixelsPerMetre:(630.5-10)/120},
  deck:{width:705,height:342,u:351.5,v:108,pixelsPerMetre:687/11.30},
  anchor:{width:793,height:387,u:342,v:218,pixelsPerMetre:(780-124)/15}
};
