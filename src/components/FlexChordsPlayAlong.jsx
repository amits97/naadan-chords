import React from "react";
import {
  FLEXCHORDS_LOGO_URL,
  flexChordsUrl,
  trackFlexChordsClick,
} from "../libs/flexchords";
import * as Styles from "../containers/Styles";

const FlexChordsPlayAlong = ({ videoId }) => (
  <Styles.FlexChordsStrip
    href={flexChordsUrl(`/chords/${videoId}`, "song_play_along")}
    target="_blank"
    rel="noopener noreferrer"
    onClick={() => trackFlexChordsClick("song_play_along", "Play Along")}
  >
    <img src={FLEXCHORDS_LOGO_URL} alt="" width="24" height="24" />
    <span>
      Play along with the song at <strong>FlexChords</strong>
    </span>
    <span className="flex-chords-strip-arrow" aria-hidden="true">
      →
    </span>
  </Styles.FlexChordsStrip>
);

export default FlexChordsPlayAlong;
