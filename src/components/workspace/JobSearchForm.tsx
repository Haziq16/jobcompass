"use client";
import { useEffect, useState } from "react";
import { Search, MapPin } from "lucide-react";
import SuggestInput from "./SuggestInput";
export default function JobSearchForm({
  query,
  location,
  onSearch,
  suggest = false,
}: {
  query: string;
  location: string;
  onSearch: (query: string, location: string) => void;
  /** Offer catalogue suggestions while typing (Discover only). */
  suggest?: boolean;
}) {
  const [draft, setDraft] = useState(query);
  const [place, setPlace] = useState(location);
  useEffect(() => setDraft(query), [query]);
  useEffect(() => setPlace(location), [location]);
  return (
    <form
      className="catalog-search job-search-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(draft.trim(), place.trim());
      }}
    >
      <label>
        <span>What are you looking for?</span>
        {suggest ? (
          <SuggestInput
            field="query"
            value={draft}
            onChange={setDraft}
            onPick={(value) => {
              setDraft(value);
              onSearch(value, place.trim());
            }}
            maxLength={200}
            placeholder="Job title, skill or company"
            icon={<Search size={19} />}
          />
        ) : (
          <div>
            <Search size={19} />
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={200}
              placeholder="Job title, skill or company"
            />
          </div>
        )}
      </label>
      <label>
        <span>Where?</span>
        {suggest ? (
          <SuggestInput
            field="location"
            value={place}
            onChange={setPlace}
            onPick={(value) => {
              setPlace(value);
              onSearch(draft.trim(), value);
            }}
            maxLength={120}
            placeholder="City, country or region"
            icon={<MapPin size={19} />}
          />
        ) : (
          <div>
            <MapPin size={19} />
            <input
              value={place}
              onChange={(event) => setPlace(event.target.value)}
              maxLength={120}
              placeholder="City, country or region"
            />
          </div>
        )}
      </label>
      <button className="primary">Search jobs</button>
    </form>
  );
}
