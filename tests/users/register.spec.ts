import request from "supertest";
import type { DataSource } from "typeorm";
import app from "../../src/app.ts";
import { AppDataSource } from "../../src/config/data-source.ts";
import { Roles } from "../../src/constants/index.ts";
import { RefreshToken } from "../../src/entities/RefreshToken.ts";
import { User } from "../../src/entities/User.ts";
import { isJWT } from "../utils/index.ts";

describe("POST /auth/register", () => {
  let connection: DataSource;

  beforeAll(async () => {
    connection = await AppDataSource.initialize();
  });

  beforeEach(async () => {
    await connection.dropDatabase();
    await connection.synchronize();
  });

  afterAll(async () => {
    // destroy database connetion
    await connection.destroy();
  });

  describe("Given all fields", () => {
    it("should return the 201 status code", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "marufkhan@gmail.com",
        password: "marufkhan",
      };

      // Act
      const response = await request(app).post("/auth/register").send(userData);

      // Assert
      expect(response.statusCode).toBe(201);
    });

    it("should return valid json response", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "marufkhan@gmail.com",
        password: "marufkhan",
      };

      // Act
      const response = await request(app).post("/auth/register").send(userData);

      // Assert
      expect(response.headers["content-type"]).toEqual(
        expect.stringContaining("json"),
      );
    });

    it("should persist the user in the database", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "marufkhan@gmail.com",
        password: "marufkhan",
      };

      // Act
      await request(app).post("/auth/register").send(userData);

      // Assert
      const userRepository = connection.getRepository(User);
      const users = await userRepository.find();

      expect(users).toHaveLength(1);
      expect(users[0]?.firstName).toBe(userData.firstName);
      expect(users[0]?.lastName).toBe(userData.lastName);
      expect(users[0]?.email).toBe(userData.email);
    });

    it("should return an id of the created user", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "marufkhan@gmail.com",
        password: "marufkhan",
      };
      // Act
      const response = await request(app).post("/auth/register").send(userData);

      // Assert
      expect(response.body).toHaveProperty("id");
      const userRepository = connection.getRepository(User);
      const users = await userRepository.find();
      expect((response.body as Record<string, string>).id).toBe(users[0]!.id);
    });

    it("should assign a customer role", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "marufkhan@gmail.com",
        password: "marufkhan",
      };
      // Act
      await request(app).post("/auth/register").send(userData);

      // Assert
      const userRepository = connection.getRepository(User);
      const users = await userRepository.find();

      expect(users[0]).toHaveProperty("role");
      expect(users[0]!.role).toBe(Roles.CUSTOMER);
    });

    it("should store the hashed password in the database", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "marufkhan@gmail.com",
        password: "marufkhan",
      };
      // Act
      await request(app).post("/auth/register").send(userData);

      // Assert
      const userRepository = connection.getRepository(User);
      const users = await userRepository.find({ select: { password: true } });

      expect(users[0]!.password).not.toBe(userData.password);
      expect(users[0]!.password).toHaveLength(60);
      expect(users[0]!.password).toMatch(/^\$2b\$\d+\$/);
    });

    it("should return 400 status code if email is already exists", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "marufkhan@gmail.com",
        password: "marufkhan",
      };
      const userRepository = connection.getRepository(User);
      await userRepository.save({ ...userData, role: Roles.CUSTOMER });

      // Act
      const response = await request(app).post("/auth/register").send(userData);
      const users = await userRepository.find();

      // Assert
      expect(response.statusCode).toBe(400);
      expect(users).toHaveLength(1);
    });

    it("should return the access token and refresh token inside the cookie", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "marufkhan@gmail.com",
        password: "marufkhan",
      };

      // Act
      const response = await request(app).post("/auth/register").send(userData);

      // Assert
      let accessToken = null;
      let refreshToken = null;

      const cookies =
        (response.headers["set-cookie"] as unknown as string[]) || [];

      cookies.forEach((cookie: string) => {
        if (cookie.startsWith("accessToken=")) {
          accessToken = cookie.split(";")[0]?.split("=")[1] ?? "";
        }
        if (cookie.startsWith("refreshToken=")) {
          refreshToken = cookie.split(";")[0]?.split("=")[1] ?? "";
        }
      });

      expect(accessToken).not.toBeNull();
      expect(refreshToken).not.toBeNull();

      expect(isJWT(accessToken)).toBeTruthy();
      expect(isJWT(refreshToken)).toBeTruthy();
    });

    it("should store the refresh token in the database", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "marufkhan@gmail.com",
        password: "marufkhan",
      };

      // Act
      const response = await request(app).post("/auth/register").send(userData);

      // Assert
      const refreshTokenRepository = connection.getRepository(RefreshToken);
      const refreshTokens = await refreshTokenRepository.find();

      expect(refreshTokens).toHaveLength(1);

      const tokens = await refreshTokenRepository
        .createQueryBuilder("refreshToken")
        .where("refreshToken.userId = :userId", { userId: response.body.id })
        .getMany();

      expect(tokens).toHaveLength(1);
    });
  });

  describe("Fields are missing", () => {
    it("should return 400 status code if email field is missing", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "",
        password: "marufkhan",
      };

      // Act
      const response = await request(app).post("/auth/register").send(userData);

      const userRepository = connection.getRepository(User);
      const users = await userRepository.find();
      // Assert
      expect(response.statusCode).toBe(400);
      expect(users).toHaveLength(0);
    });

    it("should return 400 status code if firstName field is missing", async () => {
      // Arrange
      const userData = {
        lastName: "Islam",
        email: "maruf@gmail.com",
        password: "marufkhan",
      };

      // Act
      const response = await request(app).post("/auth/register").send(userData);

      const userRepository = connection.getRepository(User);
      const users = await userRepository.find();

      // Assert
      expect(response.statusCode).toBe(400);
      expect(users).toHaveLength(0);
    });

    it("should return 400 status code if lastName field is missing", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "",
        email: "maruf@gmail.com",
        password: "marufkhan",
      };

      // Act
      const response = await request(app).post("/auth/register").send(userData);

      const userRepository = connection.getRepository(User);
      const users = await userRepository.find();

      // Assert
      expect(response.statusCode).toBe(400);
      expect(users).toHaveLength(0);
    });

    it("should return 400 status code if password field is missing", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "maruf@gmail.com",
      };

      // Act
      const response = await request(app).post("/auth/register").send(userData);

      const userRepository = connection.getRepository(User);
      const users = await userRepository.find();

      // Assert
      expect(response.statusCode).toBe(400);
      expect(users).toHaveLength(0);
    });
  });

  describe("Fields are not in proper format", () => {
    it("should trim the email field", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: " marufkhan@gmail.com ",
        password: "marufkhan",
      };

      // Act
      await request(app).post("/auth/register").send(userData);

      const userRepository = connection.getRepository(User);
      const users = await userRepository.find();
      const user = users[0] || { email: "" };

      // Assert
      expect(user.email).toBe("marufkhan@gmail.com");
    });

    it("should return 400 status code if email is not valid", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "marufkhan",
        password: "marufkhan",
      };

      // Act
      const response = await request(app).post("/auth/register").send(userData);

      const userRepository = connection.getRepository(User);
      const users = await userRepository.find();

      // Assert
      expect(response.statusCode).toBe(400);
      expect(users).toHaveLength(0);
    });

    it("should return 400 status code if password length is less than 8 characters", async () => {
      // Arrange
      const userData = {
        firstName: "Rashedul",
        lastName: "Islam",
        email: "marufkhan@gmail.com",
        password: "1234",
      };

      // Act
      const response = await request(app).post("/auth/register").send(userData);

      const userRepository = connection.getRepository(User);
      const users = await userRepository.find();

      // Assert
      expect(response.statusCode).toBe(400);
      expect(users).toHaveLength(0);
    });
  });
});
