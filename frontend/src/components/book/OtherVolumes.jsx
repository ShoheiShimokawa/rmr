import { ButtonBase } from "@mui/material";
import { Book } from "./Book";
import { useOtherVolumes } from "../../hooks/useOtherVolumes";
import { toBookFromSearchResult } from "../../util";

const volumeName = ({ volume, title }) => {
  if (!volume) return title;
  if (/^([上中下]|\d+)$/.test(volume)) return `${volume}巻`;
  if (/^[前後]$/.test(volume)) return `${volume}編`;
  return volume;
};

/** 同じ作品のほかの巻を表紙と巻の名前で並べる。無ければ何も表示しない。 */
export const OtherVolumes = ({ book, onSelect }) => {
  const { data: volumes = [] } = useOtherVolumes(book);
  if (volumes.length === 0) return null;

  return (
    <div className="mt-2 mb-2">
      <div className="ml-1 mb-1 font-soft font-bold">同じ作品のほかの巻</div>
      <div className="flex gap-3 overflow-x-auto p-1">
        {volumes.map((volume) => (
          <ButtonBase
            key={volume.sourceId}
            component="div"
            aria-label={`${volume.title} ${volumeName(volume)}`}
            onClick={() => onSelect(toBookFromSearchResult(volume))}
            sx={{ display: "flex", flexDirection: "column", flexShrink: 0 }}
          >
            <Book src={volume.thumbnail} width="60px" height="90px" />
            <div className="mt-1 text-xs font-soft max-w-[72px] truncate">
              {volumeName(volume)}
            </div>
          </ButtonBase>
        ))}
      </div>
    </div>
  );
};
