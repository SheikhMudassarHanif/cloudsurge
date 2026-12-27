import { BadRequestException, Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { COOKIE, Public, readToken } from './auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public() @Post('login') @HttpCode(200)
  login(@Body() body: { username?: unknown; password?: unknown }, @Res({ passthrough: true }) res: Response) {
    if (typeof body?.username !== 'string' || typeof body?.password !== 'string' || body.password.length > 200)
      throw new BadRequestException('Username and password are required');
    const { token, user } = this.auth.login(body.username, body.password);
    // "secure" is off only because this runs on http://localhost
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/' });
    return user;
  }

  @Get('me')
  me(@Req() req: any) { return req.user; }

  @Post('logout') @HttpCode(204)
  logout(@Req() req: any, @Res({ passthrough: true }) res: Response) {
    this.auth.logout(readToken(req.headers.cookie), req.user);
    res.clearCookie(COOKIE, { path: '/' });
  }
}
