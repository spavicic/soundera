// Plain links to open.spotify.com. Spotify's API, SDK and embedded player are deliberately not used:
// their terms forbid games and trivia quizzes without Spotify's written approval.
const ids={
 "Respect – Aretha Franklin":"7s25THrKz86DM225dOYwnr",
 "Dancing Queen – ABBA":"0GjEhVFGZW8afUYGChu3Rr",
 "Imagine – John Lennon":"7pKfPomDEeI4TPT6EOYjn9",
 "Billie Jean – Michael Jackson":"7J1uxwnxfQLu4APicE5Rnj",
 "Like a Prayer – Madonna":"2v7ywbUzCgcVohHaKUcacV",
 "Wonderwall – Oasis":"1qPbGZqppFwLwcBC1JQ6Vr",
 "Smells Like Teen Spirit – Nirvana":"4CeeEOM32jQcH3eN9Q2dGj",
 "Rolling in the Deep – Adele":"5ei5hxLl7yUk2WplfA42kf",
 "Get Lucky – Daft Punk":"2Foc5Q5nqNiosCNqttzHof",
 "Bad Guy – Billie Eilish":"2Fxmhks0bxGSBdJ92vM42m",
 "Blinding Lights – The Weeknd":"0VjIjW4GlUZAMYd2vXMi3b",
 "Hey Ya! – Outkast":"2PpruBYCo4H7WOBJ7Q2EwM",
 "Crazy – Gnarls Barkley":"2N5zMZX7YeL1tico8oQxa9",
 "Lose Yourself – Eminem":"7MJQ9Nfxzh8LPZ9e9u68Fq",
 "I Will Survive – Gloria Gaynor":"5f22DmcDGpsaG5RbUzVRow",
 "Hotel California – Eagles":"40riOy7x9W7GXjyGp4pjAv",
 "Don't Stop Me Now – Queen":"5T8EDUDqKcs6OSOwEsfqG7",
 "Sweet Dreams (Are Made of This) – Eurythmics":"1TfqLAPs4K3s2rJMoCokcS",
 "Take On Me – a-ha":"2WfaOiMkCvy7F5fcp2zZ8L",
 "Everybody Wants to Rule the World – Tears for Fears":"4RvWPyQ5RL0ao9LPZeSouE",
 "Losing My Religion – R.E.M.":"31AOj9sFz2gM0O3hMARRBx",
 "No Scrubs – TLC":"1KGi9sZVMeszgZOWivFpxs",
 "Toxic – Britney Spears":"6I9VzXrHxO9rA9A5euc8Ak",
 "Poker Face – Lady Gaga":"1QV6tiMFM6fSOKOGLMHYYg",
 "Umbrella – Rihanna":"49FYlytm3dAAraYgpoJZux",
 "Viva la Vida – Coldplay":"1mea3bSkSGXuIRvnydlB5b",
 "Mr. Brightside – The Killers":"003vvx7Niy0yvhvHt4a68B",
 "Seven Nation Army – The White Stripes":"3dPQuX8Gs42Y7b454ybpMR",
 "Hound Dog – Elvis Presley":"64Ny7djQ6rNJspquof2KoX",
 "Johnny B. Goode – Chuck Berry":"2QfiRTz5Yc8DdShCxG1tB2",
 "California Dreamin' – The Mamas & the Papas":"1ZEOIhSn6BKErV59bIgn76",
 "Paint It Black – The Rolling Stones":"63T7DJ1AFDD6Bn8VzG6JE8",
 "Heroes – David Bowie":"7Jh1bpe76CNTCgdgAdBw4Z",
 "Blue Monday – New Order":"6hHc7Pks7wtBIW8Z6A0iFq",
 "Nothing Compares 2 U – Sinéad O'Connor":"3nvuPQTw2zuFAVuLsC9IYQ",
 "The Sign – Ace of Base":"0hrBpAOgrt8RXigk83LLNE",
 "Crazy in Love – Beyoncé":"0TwBtDAWpkpM3srywFVOV5",
 "Happy – Pharrell Williams":"60nZcImufyMA1MKQY3dcCH",
 "Shape of You – Ed Sheeran":"7qiZfU4dY1lWllzX7mPBI3",
 "Flowers – Miley Cyrus":"4DHcnVTT87F0zZhRPYmZ3B",
 "Watermelon Sugar – Harry Styles":"1e9oZCCiX42nJl0AcqriVo",
 "As It Was – Harry Styles":"4LRPiXqCikLlN15c3yImP7",
 "Dreams – Fleetwood Mac":"5TDZyWDfbQFQJabbPwImVY",
 "Born to Run – Bruce Springsteen":"6hTcuIQa0sxrrByu9wTD7s",
 "Heart of Glass – Blondie":"4v2rkl1mC3zVAz0nXMx9r4",
 "Africa – Toto":"2374M0fQpWi3dLnB54qaLX",
 "One – U2":"3G69vJMWsX6ZohTykad2AU",
 "Chandelier – Sia":"4VrWlk8IQxevMvERoX08iC"
};
// Songs from custom lists have no known ID, so they open Spotify's search instead.
const target=({title,artist})=>{
 const id=ids[title+' – '+artist];
 return id?['track',id]:['search',encodeURIComponent(title+' '+artist)];
};
export const spotifyUrl=t=>'https://open.spotify.com/'+target(t).join('/');
// Opens the installed app. Android falls back to the web page by itself when the app is missing;
// elsewhere nothing happens, so the UI always shows spotifyUrl next to it.
export const spotifyAppUrl=(t,userAgent=globalThis.navigator?.userAgent??'')=>/Android/i.test(userAgent)
 ?'intent://open.spotify.com/'+target(t).join('/')+'#Intent;scheme=https;package=com.spotify.music;S.browser_fallback_url='+encodeURIComponent(spotifyUrl(t))+';end'
 :'spotify:'+target(t).join(':');
