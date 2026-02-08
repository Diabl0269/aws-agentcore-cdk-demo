"""Weather tools using Open-Meteo free API (no API key required)."""

from typing import Any

import httpx
import structlog

logger = structlog.get_logger()

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
WEATHER_URL = "https://api.open-meteo.com/v1/forecast"

# WMO Weather interpretation codes
WMO_CODES = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Foggy",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Slight snow",
    73: "Moderate snow",
    75: "Heavy snow",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
}


def _geocode(city: str) -> dict[str, Any] | None:
    """Geocode a city name to lat/lon coordinates."""
    try:
        response = httpx.get(
            GEOCODING_URL,
            params={"name": city, "count": 1, "language": "en", "format": "json"},
            timeout=10,
        )
        response.raise_for_status()
        data = response.json()

        results = data.get("results", [])
        if not results:
            return None

        result = results[0]
        return {
            "name": result["name"],
            "country": result.get("country", ""),
            "latitude": result["latitude"],
            "longitude": result["longitude"],
        }
    except Exception as e:
        logger.error("Geocoding failed", city=city, error=str(e))
        return None


def get_current_weather(city: str) -> dict[str, Any]:
    """Get current weather for a city using Open-Meteo API."""
    location = _geocode(city)
    if not location:
        return {"success": False, "error": f"City not found: {city}"}

    try:
        response = httpx.get(
            WEATHER_URL,
            params={
                "latitude": location["latitude"],
                "longitude": location["longitude"],
                "current": "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m",
                "temperature_unit": "celsius",
                "wind_speed_unit": "kmh",
            },
            timeout=10,
        )
        response.raise_for_status()
        data = response.json()
        current = data.get("current", {})

        weather_code = current.get("weather_code", 0)

        return {
            "success": True,
            "result": {
                "city": location["name"],
                "country": location["country"],
                "temperature_c": current.get("temperature_2m"),
                "apparent_temperature_c": current.get("apparent_temperature"),
                "humidity_percent": current.get("relative_humidity_2m"),
                "wind_speed_kmh": current.get("wind_speed_10m"),
                "wind_direction_degrees": current.get("wind_direction_10m"),
                "conditions": WMO_CODES.get(weather_code, f"Unknown ({weather_code})"),
            },
        }
    except Exception as e:
        logger.error("Weather API failed", city=city, error=str(e))
        return {"success": False, "error": f"Failed to get weather: {str(e)}"}


def get_forecast(city: str, days: int = 3) -> dict[str, Any]:
    """Get weather forecast for a city using Open-Meteo API."""
    location = _geocode(city)
    if not location:
        return {"success": False, "error": f"City not found: {city}"}

    days = min(max(days, 1), 7)

    try:
        response = httpx.get(
            WEATHER_URL,
            params={
                "latitude": location["latitude"],
                "longitude": location["longitude"],
                "daily": "temperature_2m_max,temperature_2m_min,weather_code,precipitation_sum,wind_speed_10m_max",
                "temperature_unit": "celsius",
                "wind_speed_unit": "kmh",
                "forecast_days": days,
            },
            timeout=10,
        )
        response.raise_for_status()
        data = response.json()
        daily = data.get("daily", {})

        forecasts = []
        dates = daily.get("time", [])
        weather_codes = daily.get("weather_code", [])
        temp_maxes = daily.get("temperature_2m_max", [])
        temp_mins = daily.get("temperature_2m_min", [])
        precip = daily.get("precipitation_sum", [])
        wind_maxes = daily.get("wind_speed_10m_max", [])

        for i, date in enumerate(dates):
            code = weather_codes[i] if i < len(weather_codes) else 0
            forecasts.append({
                "date": date,
                "temp_max_c": temp_maxes[i] if i < len(temp_maxes) else None,
                "temp_min_c": temp_mins[i] if i < len(temp_mins) else None,
                "conditions": WMO_CODES.get(code, f"Unknown ({code})"),
                "precipitation_mm": precip[i] if i < len(precip) else 0,
                "max_wind_speed_kmh": wind_maxes[i] if i < len(wind_maxes) else None,
            })

        return {
            "success": True,
            "result": {
                "city": location["name"],
                "country": location["country"],
                "forecast_days": len(forecasts),
                "forecasts": forecasts,
            },
        }
    except Exception as e:
        logger.error("Forecast API failed", city=city, error=str(e))
        return {"success": False, "error": f"Failed to get forecast: {str(e)}"}
