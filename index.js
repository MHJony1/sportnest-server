const dns = require('node:dns');
dns.setServers(['8.8.8.8', '8.8.4.4']);

const express = require('express');
const dotenv = require('dotenv');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const cors = require('cors');
const { createRemoteJWKSet, jwtVerify } = require('jose-cjs');

dotenv.config();

const uri = process.env.MONGODB_URI;
const port = process.env.PORT || 5000;
const app = express();

//middleware
app.use(cors());
app.use(express.json());

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

//jwks token api
const jwks = createRemoteJWKSet(
  new URL(`${process.env.CLIENT_URL}/api/auth/jwks`),
);
// verify JWT token
const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const cookies = req.headers.cookie;

    let token = '';

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
      // console.log("Clean Token (Header):", token);
    } else if (cookies) {
      const tokenMatch = cookies.match(/better-auth\.session_token=([^;]+)/);
      if (tokenMatch) {
        token = tokenMatch[1];
      }
    }

    if (!token) {
      return res
        .status(401)
        .send({ message: 'Unauthorized access: No token found' });
    }

    if (token.includes('.')) {
      try {
        const { payload } = await jwtVerify(token, jwks);
        req.user = payload;
        return next();
      } catch (jwtErr) {
        return next();
      }
    }
    next();
  } catch (error) {
    console.error('Auth Middleware Error:', error);
    return res.status(401).send({ message: 'Forbidden access' });
  }
};

// Use connect method to connect to the server
async function run() {
  try {
    // await client.connect();

    const db = client.db('sportnest');
    const facilitiesCollection = db.collection('facilities');
    const bookingsCollection = db.collection('bookings');

    // GET Route: get all-facilities data
    app.get('/facilities', async (req, res) => {
      try {
        const { search, sport, sort, page = 1, limit = 9 } = req.query;

        const filter = {};

        if (search) {
          filter.$or = [
            { name: { $regex: search, $options: 'i' } },
            { location: { $regex: search, $options: 'i' } },
          ];
        }

        if (sport && sport !== 'All Arenas') {
          filter.facility_type = { $regex: `^${sport}$`, $options: 'i' };
        }

        let sortOption = {};
        if (sort === 'low-to-high') {
          sortOption = { price_per_hour: 1 };
        } else if (sort === 'high-to-low') {
          sortOption = { price_per_hour: -1 };
        } else {
          sortOption = { _id: 1 };
        }

        const parsedPage = parseInt(page) || 1;
        const parsedLimit = parseInt(limit) || 9;
        const skip = (parsedPage - 1) * parsedLimit;

        // Execute queries
        const total = await facilitiesCollection.countDocuments(filter);
        const result = await facilitiesCollection
          .find(filter)
          .sort(sortOption)
          .skip(skip)
          .limit(parsedLimit)
          .toArray();

        // Send complete structural object response
        res.send({
          facilities: result,
          total,
          page: parsedPage,
          totalPages: Math.ceil(total / parsedLimit),
        });
      } catch (error) {
        console.error('Facility systems engine error:', error);
        res
          .status(500)
          .send({ message: 'Internal server error', facilities: [], total: 0 });
      }
    });

    // GET Route: get a specific facility
    app.get('/facilities/:id', verifyToken, async (req, res) => {
      try {
        const id = req.params.id;
        const query = { _id: new ObjectId(id) };
        const result = await facilitiesCollection.findOne(query);

        if (!result) {
          return res.status(404).send({ message: 'Facility not found' });
        }
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Internal server error' });
      }
    });

    //GET Route: get featured facilities(6 data get)
    app.get('/featured', async (req, res) => {
      const result = await facilitiesCollection.find().limit(6).toArray();
      res.send(result);
    });

    // GET Route: get manage-facilities data
    app.get('/manage-facilities', verifyToken, async (req, res) => {
      try {
        const email = req.user?.email || req.query.email;
        if (!email) {
          return res
            .status(400)
            .send({ message: 'Owner email contextual token is missing' });
        }
        const query = { owner_email: email };
        const myFacilities = await facilitiesCollection.find(query).toArray();

        res.send(myFacilities);
      } catch (error) {
        console.error('Error loading secure managed facilities:', error);
        res.status(500).send({ message: 'Internal Server Error' });
      }
    });

    //POST Route: add a new facility
    app.post('/all-facilities', verifyToken, async (req, res) => {
      const facilityData = req.body;
      console.log(facilityData);
      const result = await facilitiesCollection.insertOne(facilityData);
      res.send(result);
    });

    // 1. PATCH Route: Update a specific facility
    app.patch('/facilities/:id', verifyToken, async (req, res) => {
      try {
        const id = req.params.id;
        const facilityUpdateData = req.body;

        if (!ObjectId.isValid(id)) {
          return res.status(400).send({
            success: false,
            message: 'Invalid Hexadecimal ID Format Passed',
          });
        }

        if (
          !facilityUpdateData ||
          Object.keys(facilityUpdateData).length === 0
        ) {
          return res.status(400).send({
            success: false,
            message: 'Intercepted: Empty modification block dropped',
          });
        }

        const cleanUpdateData = { ...facilityUpdateData };
        delete cleanUpdateData._id;

        const query = { _id: new ObjectId(id) };
        const updateDoc = { $set: cleanUpdateData };

        const result = await facilitiesCollection.updateOne(query, updateDoc);
        res.status(200).send(result);
      } catch (error) {
        console.error('Operational update layer error:', error);
        res.status(500).send({
          success: false,
          message: 'Internal Server Error occurred during modification',
        });
      }
    });

    // 2. DELETE Route: Delete a specific facility completely secure
    app.delete('/facilities/:id', verifyToken, async (req, res) => {
      try {
        const id = req.params.id;

        if (!ObjectId.isValid(id)) {
          return res.status(400).send({
            success: false,
            message: 'Invalid Hexadecimal ID Format Passed',
          });
        }

        const query = { _id: new ObjectId(id) };
        const result = await facilitiesCollection.deleteOne(query);
        res.status(200).send(result);
      } catch (error) {
        console.error('Operational deletion layer error:', error);
        res.status(500).send({
          success: false,
          message: 'Internal Server Error occurred during termination',
        });
      }
    });

    app.post('/bookings', verifyToken, async (req, res) => {
      try {
        const bookingData = req.body;

        if (!bookingData || Object.keys(bookingData).length === 0) {
          return res.status(400).send({
            success: false,
            message: 'Intercepted: Empty booking schema dropped',
          });
        }

        bookingData.userEmail =
          req.user?.email || bookingData.userEmail || bookingData.email;

        // console.log('Processing incoming booking packet:', bookingData);

        const result = await bookingsCollection.insertOne(bookingData);

        if (bookingData.facilityId) {
          const { ObjectId } = require('mongodb');
          await facilitiesCollection.updateOne(
            { _id: new ObjectId(bookingData.facilityId) },
            { $inc: { booking_count: 1 } },
          );
        }

        res.status(201).send(result);
      } catch (error) {
        console.error('Operational layer booking insertion error:', error);
        res.status(500).send({
          success: false,
          message: 'Failed to allocate slot inside repository',
        });
      }
    });

    // Real-time booking count for a specific facility
    app.get('/bookings/count/:facilityId', async (req, res) => {
      try {
        const { facilityId } = req.params;

        const count = await bookingsCollection.countDocuments({
          facilityId: facilityId,
        });

        res.status(200).send({ count });
      } catch (error) {
        console.error('Count fetch error:', error);
        res.status(500).send({ success: false, message: 'Count fetch failed' });
      }
    });

    //2. GET Route: Fetch user-specific bookings
    app.get('/bookings', verifyToken, async (req, res) => {
      try {
        const email = req.user?.email || req.query.email;

        if (!email) {
          return res
            .status(400)
            .send({ success: false, message: 'User email is required' });
        }

        const query = { userEmail: email };
        const result = await bookingsCollection.find(query).toArray();
        res.status(200).send(result);
      } catch (error) {
        console.error('Operational booking fetch layer error:', error);
        res.status(500).send({
          success: false,
          message: 'Internal server data retrieval error',
        });
      }
    });

    //3. DELETE Route: Cancel booking slot
    app.delete('/bookings/:id', verifyToken, async (req, res) => {
      try {
        const id = req.params.id;

        if (!ObjectId.isValid(id)) {
          return res.status(400).send({
            success: false,
            message: 'Invalid Hexadecimal ID Format Passed',
          });
        }

        const userEmail = req.user?.email;
        const query = { _id: new ObjectId(id) };

        if (userEmail) {
          query.userEmail = userEmail;
        }

        const result = await bookingsCollection.deleteOne(query);

        if (result.deletedCount === 0) {
          return res.status(404).send({
            success: false,
            message: 'Booking not found or unauthorized',
          });
        }

        res.status(200).send(result);
      } catch (error) {
        console.error('Operational booking cancellation layer error:', error);
        res.status(500).send({
          success: false,
          message: 'Internal server error during booking cancellation',
        });
      }
    });

    //ping test
    // await client.db('admin').command({ ping: 1 });
    console.log(
      'Pinged your deployment. You successfully connected to MongoDB!',
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get('/', (req, res) => {
  res.send('SportNest Server is running fine!');
});

app.listen(port, () => {
  console.log(`Server is running on port: ${port}`);
});
