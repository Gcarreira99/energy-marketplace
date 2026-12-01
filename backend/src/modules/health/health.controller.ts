import { Controller, Get } from "@nestjs/common";

// Hosting platforms poll this to know the service is up.
@Controller("health")
export class HealthController {
  @Get()
  check() {
    return { status: "ok" };
  }
}
