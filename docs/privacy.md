# Privacy

Heart Rate measures your pulse with the camera of your phone. All processing happens on the phone.

## Camera

- The camera and the flash are on only while you measure.
- Each picture is reduced to a few average brightness values on your phone and then discarded. Pictures are never stored or sent.
- One picture from the start of your latest measurement stays in the memory of the app, see below.

## What is stored

Only your results are stored, in the storage of your browser on your phone:

- date and time, heart rate, confidence and signal quality
- length of the measurement, pictures per second, whether the flash was on
- the version of the calculation and the name your browser gives itself (user agent)

The app also remembers that you have seen the guide and which language you chose.

The brightness values and one picture of your latest measurement stay in the memory of the app, so that the page *How it was calculated* can show how the result came about. They are never stored and are gone when you measure again, reload the page or close the app.

None of this is sent anywhere. There are no accounts, no analytics, no advertising and no third-party scripts. The security headers of the site do not allow the app to connect to other servers.

## Deleting and keeping results

- **Delete:** open *Your results* and tap *Delete all results*. To remove the two settings as well, clear the data of this site in your browser.
- **Keep:** browsers may clear the storage of sites you have not opened for a while. Save a CSV file of results you want to keep. What happens to that file afterwards is up to you.

## Loading the app

The app is hosted by Vercel. As with every website, the host receives your IP address and browser name when the page is loaded. Once loaded, the app also works without a connection.

## Development

When a developer runs the app on their own computer with `npm run dev`, measurements made through that computer are saved on it as brightness values, to improve the calculation. This code is not part of the public app.

## Not a medical device

The app is an educational project. Do not use it to diagnose, treat or monitor any condition.
